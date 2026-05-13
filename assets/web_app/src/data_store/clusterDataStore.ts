import { create } from "zustand";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Container = {
    name: string;
    lastStatus: string;
    cpu: string;
    healthStatus: string;
    memory: string | null;
    image: string;
};

export type Task = {
    cpu: string;
    lastStatus: string;
    platformFamily: string | null;
    platformVersion: string | null;
    healthStatus: string;
    capacityProviderName: string;
    launchType: string;
    containerInstanceArn: string;
    desiredStatus: string;
    taskArn: string;
    memory: string;
    createdAt: string;
    startedAt: string;
    IsFargate: boolean;
    containers: Container[];
};

export type EC2Instance = {
    instanceId: string;
    architecture: string;
    instanceLifecycle: string;
    instanceType: string;
    availabilityZone: string;
    platform: string | null;
    subnetId: string;
    vpcId: string;
    isGraviton: boolean;
};

export type Resources = {
    CPU: { registered: number; remaining: number };
    MEMORY: { registered: number; remaining: number };
};

export type ContainerInstance = {
    runningTasksCount: number;
    capacityProviderName: string;
    containerInstanceArn: string;
    version: number;
    status: string;
    registeredAt: string;
    pendingTasksCount: number;
    resources: Resources;
    containerInstanceId: string;
    isFargate: boolean;
    ec2Instance: EC2Instance;
    tasks: Task[];
};

export type Item = {
    clusterName: string;
    runningTasksCount: number;
    status: string;
    pendingTasksCount: number;
    clusterArn: string;
    activeServicesCount: number;
    containerInstances: ContainerInstance[];
};

export type FilterConfig = {
    filteringProperties: {}[];
    filteringOptions: {}[];
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildIndex(items: Item[]): Record<string, number> {
    const idx: Record<string, number> = {};
    for (let i = 0; i < items.length; i++) idx[items[i].clusterName] = i;
    return idx;
}

/** Immutably update one cluster by name; no-ops if not found. */
function patchCluster(
    items: Item[],
    clusterName: string,
    updater: (cluster: Item) => Item
): Item[] {
    return items.map((c) => (c.clusterName === clusterName ? updater(c) : c));
}

/** Derive clusterName from a containerInstanceArn.
 *  ARN format: arn:aws:ecs:<region>:<account>:container-instance/<clusterName>/<id>
 */
function clusterFromInstanceArn(arn: string): string {
    return arn.split("/")[1];
}

/** Derive clusterName from a taskArn via its containerInstanceArn — but tasks
 *  also embed the cluster directly in their own ARN:
 *  arn:aws:ecs:<region>:<account>:task/<clusterName>/<id>
 *  We use the task ARN for cluster lookup and the containerInstanceArn to find
 *  the right instance bucket.
 */
function clusterFromTaskArn(taskArn: string): string {
    return taskArn.split("/")[1];
}

// ─── Store ────────────────────────────────────────────────────────────────────

type StoreState = {
    items: Item[];
    indexById: Record<string, number>;

    // ── existing cluster-level ops ──────────────────────────────────────────
    setMany: (items: Item[]) => void;
    upsertItem: (a: Item) => void;
    applyPatch: (id: string, patch: Partial<Item>) => void;
    getById: (id: string) => Item | undefined;
    deleteById: (id: string) => void;

    // ── container instance ops ─────────────────────────────────────────────

    /** Add or update a ContainerInstance to its cluster (derived from the ARN). */
    upsertContainerInstance: (containerInstance: ContainerInstance) => void;

    /** Remove a ContainerInstance by ARN. */
    removeContainerInstance: (containerInstanceArn: string) => void;

    // ── task ops ───────────────────────────────────────────────────────────

    /** Add or update a Task into the ContainerInstance identified by task.containerInstanceArn. */
    upsertTask: (task: Task) => void;

    /** Remove a Task by ARN from whichever ContainerInstance holds it. */
    removeTask: (taskArn: string) => void;

    // ── filtering ops ───────────────────────────────────────────────────────────

    getFilterConfig: (clusterName: string) => FilterConfig;
};

export const useClusterDataStore = create<StoreState>((set, get) => ({
    items: [],
    indexById: {},

    // ── existing ops (unchanged logic, extended Item type) ──────────────────

    setMany: (items) =>
        set(() => ({ items, indexById: buildIndex(items) })),

    upsertItem: (a) =>
        set((state) => {
            const existingIndex = state.indexById[a.clusterName];

            let items =
                existingIndex === undefined
                    ? state.items.slice()
                    : state.items.filter((_, i) => i !== existingIndex);

            const insertAt = items.findIndex((item) => a.clusterName < item.clusterName);

            if (insertAt === -1) items.push(a);
            else items.splice(insertAt, 0, a);

            return { items, indexById: buildIndex(items) };
        }),

    applyPatch: (id, patch) =>
        set((state) => {
            const existingIndex = state.indexById[id];

            const updatedItem: Item =
                existingIndex === undefined
                    ? ({ clusterName: id, ...patch } as Item)
                    : ({ ...state.items[existingIndex], ...patch } as Item);

            let items =
                existingIndex === undefined
                    ? state.items.slice()
                    : state.items.filter((_, i) => i !== existingIndex);

            const insertAt = items.findIndex(
                (item) => updatedItem.clusterName < item.clusterName
            );

            if (insertAt === -1) items.push(updatedItem);
            else items.splice(insertAt, 0, updatedItem);

            return { items, indexById: buildIndex(items) };
        }),

    getById: (id) => {
        const { items, indexById } = get();
        const i = indexById[id];

        return i === undefined ? undefined : items[i];
    },

    deleteById: (id) =>
        set((state) => {
            const existingIndex = state.indexById[id];

            if (existingIndex === undefined) return state;

            const items = state.items.filter((_, i) => i !== existingIndex);

            return { items, indexById: buildIndex(items) };
        }),

    // ── container instance ops ──────────────────────────────────────────────

    upsertContainerInstance: (instance) =>
        set((state) => ({
            items: patchCluster(
                state.items,
                clusterFromInstanceArn(instance.containerInstanceArn),
                (cluster) => {
                    const existingIndex = cluster.containerInstances.findIndex(
                        (ci) => ci.containerInstanceArn === instance.containerInstanceArn
                    );

                    const containerInstances = existingIndex === -1
                        ? [...cluster.containerInstances, instance]
                        : cluster.containerInstances.map((ci, i) =>
                            i === existingIndex ? { ...ci, ...instance } : ci
                        );

                    return { ...cluster, containerInstances };
                }
            ),
        })),

    removeContainerInstance: (containerInstanceArn) =>
        set((state) => ({
            items: patchCluster(
                state.items,
                clusterFromInstanceArn(containerInstanceArn),
                (cluster) => ({
                    ...cluster,
                    containerInstances: cluster.containerInstances.filter(
                        (ci) => ci.containerInstanceArn !== containerInstanceArn
                    ),
                })
            ),
        })),

    // ── task ops ────────────────────────────────────────────────────────────

    upsertTask: (task) =>
        set((state) => ({
            items: patchCluster(
                state.items,
                clusterFromTaskArn(task.taskArn),
                (cluster) => ({
                    ...cluster,
                    containerInstances: cluster.containerInstances.map((ci) => {
                        if (ci.containerInstanceArn !== task.containerInstanceArn) return ci;

                        const existingIndex = ci.tasks.findIndex(
                            (t) => t.taskArn === task.taskArn
                        );

                        const tasks = existingIndex === -1
                            ? [...ci.tasks, task]
                            : ci.tasks.map((t, i) =>
                                i === existingIndex ? { ...t, ...task } : t
                            );

                        return { ...ci, tasks };
                    }),
                })
            ),
        })),

    removeTask: (taskArn) =>
        set((state) => ({
            items: patchCluster(
                state.items,
                clusterFromTaskArn(taskArn),
                (cluster) => ({
                    ...cluster,
                    containerInstances: cluster.containerInstances.map((ci) => ({
                        ...ci,
                        tasks: ci.tasks.filter((t) => t.taskArn !== taskArn),
                    })),
                })
            ),
        })),

    getFilterConfig: (clusterName: string): FilterConfig => {
        const { items, indexById } = get();
        const i = indexById[clusterName];

        if (i === undefined) return { filteringProperties: [], filteringOptions: [] };

        const cluster = items[i];

        const filteringProperties = [
            {
                key: 'launchType',
                propertyLabel: 'Launch type',
                groupValuesLabel: 'Launch type values',
                operators: ['=', '!='],
            },
            {
                key: 'capacityProviderName',
                propertyLabel: 'Capacity provider',
                groupValuesLabel: 'Capacity provider values',
                operators: ['=', '!='],
            },
            {
                key: 'containerInstanceId',
                propertyLabel: 'Container instance',
                groupValuesLabel: 'Container instance values',
                operators: ['=', '!='],
            },
            {
                key: 'availabilityZone',
                propertyLabel: 'Availability zone',
                groupValuesLabel: 'Availability zone values',
                operators: ['=', '!='],
            },
            {
                key: 'containerName',
                propertyLabel: 'Container name',
                groupValuesLabel: 'Container name values',
                operators: ['=', '!=', ':'],
            },
        ];

        const launchTypes       = new Set<string>();
        const capacityProviders = new Set<string>();
        const instanceIds       = new Set<string>();
        const azs               = new Set<string>();
        const containerNames    = new Set<string>();

        for (const ci of cluster.containerInstances ?? []) {
            if (ci.containerInstanceId !== 'FARGATE' && ci.containerInstanceId !== 'FARGATE_SPOT') {
                instanceIds.add(ci.containerInstanceId);
            }

            if (!ci.isFargate) azs.add(ci.ec2Instance.availabilityZone);

            for (const task of ci.tasks) {
                launchTypes.add(task.launchType);
                capacityProviders.add(task.capacityProviderName);

                for (const container of task.containers) {
                    containerNames.add(container.name);
                }
            }
        }

        const toOptions = (propertyKey: string, values: Set<string>): { propertyKey: string; value: string }[] =>
            Array.from(values).sort().map((value) => ({ propertyKey, value }));

        const filteringOptions = [
            ...toOptions('launchType', launchTypes),
            ...toOptions('capacityProviderName', capacityProviders),
            ...toOptions('containerInstanceId', instanceIds),
            ...toOptions('availabilityZone', azs),
            ...toOptions('containerName', containerNames),
        ];

        return { filteringProperties, filteringOptions };
    },
}));