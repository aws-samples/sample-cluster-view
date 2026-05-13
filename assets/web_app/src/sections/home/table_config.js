import {ClusterStatus} from "../../utils/clusterUtils";
import {CustomLink} from '../../reusable_components/link/link'
import {Badge} from "@cloudscape-design/components";

export const TEXTS = {loadingText: "Retrieving ECS clusters...", emptyTitle: 'No ECS clusters', emptyMessage: 'There are no ECS clusters in the selected region.'}

export const FILTERING_PROPERTIES = [
    {
        propertyLabel: 'Name',
        key: 'clusterName',
        groupValuesLabel: 'Cluster names',
        operators: [':', '!:', '=', '!='],
    },
];

export function buildColumnDefinitions(region) {
    const rawColumns = [
        {
            id: 'clusterName',
            sortingField: 'clusterName',
            header: 'Cluster name',
            cell: item => ( <CustomLink href={`/clusters/${item?.clusterName ?? ''}?region=${region}`}>{item?.clusterName ?? ''}</CustomLink>),
        },
        {
            id: 'status',
            sortingField: 'status',
            header: 'Status',
            cell: item => <ClusterStatus statusStr={item?.status ?? 'ACTIVE'} />,
        },
        {
            id: 'runningTasks',
            sortingField: 'runningTasks',
            header: 'Running tasks',
            cell: item => <Badge color={'green'}>{item?.runningTasksCount ?? 0}</Badge>,
        },
        {
            id: 'pendingTasks',
            sortingField: 'pendingTasks',
            header: 'Pending tasks',
            cell: item => <Badge>{item?.pendingTasksCount ?? 0}</Badge>,
        },
        {
            id: 'activeServices',
            sortingField: 'activeServices',
            header: 'Active services',
            cell: item => <Badge color={'green'}>{item?.activeServicesCount ?? 0}</Badge>
        },
    ];

    return rawColumns.map(column => ({...column}));
}