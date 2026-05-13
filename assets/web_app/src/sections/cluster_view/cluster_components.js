import {useEffect, useState} from "react";
import {Tooltip as ReactTooltip} from "react-tooltip";
import {
    AzBadge,
    ContainerInstanceStatus, getContainerInstanceColor,
    getTaskColor,
    GravitonBadge, HealthStatus,
    SpotBadge,
    TaskStatus
} from "../../utils/clusterUtils";
import {Badge, Box, KeyValuePairs, SpaceBetween, TextContent} from "@cloudscape-design/components";
import {capitalize, formatCpu, formatDate, formatMemory} from "../../utils/formatting";
import {AnimatePresence, motion} from "framer-motion";

const TOOLTIP_STYLE = {
    backgroundColor: 'white',
    borderRadius: '6px',
    boxShadow: '0 3px 6px rgba(0, 7, 22, 0.1)',
    zIndex: 9999,
}

const ResourceBar = ({label, used, total}) => {
    const pct = Math.min((used / total) * 100, 100);
    const [height, setHeight] = useState(0);

    useEffect(() => {
        const id = requestAnimationFrame(() => setHeight(pct));
        return () => cancelAnimationFrame(id);
    }, [pct]);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: '24px' }}>
            <div style={{ fontSize: '10px', color: '#424650' }}>
                {label}
            </div>

            <div style={{
                width: '10px',
                height: '125px',
                backgroundColor: 'rgba(140, 140, 148, 0.2)',
                borderRadius: '4px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end'
            }}>
                <div style={{
                    width: '100%',
                    height: `${height}%`,
                    backgroundColor: '#006ce0',
                    borderRadius: '4px',
                    transition: 'height 0.3s ease'
                }} />
            </div>

            <div style={{ fontSize: '10px', color: '#424650' }}>
                {Math.round(pct)}%
            </div>
        </div>
    );
};

const CustomTooltip = ({ id, place, children }) => (
    <ReactTooltip
        border='2px solid #b4b4bb'
        opacity={1}
        style={TOOLTIP_STYLE}
        id={id}
        place={place}
        render={() => children}
        delayShow={300}
        globalCloseEvents={{scroll: true, resize: true}}
    />
)

const Header = ({item}) => (
    <div data-tooltip-id={item.containerInstanceId} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {!item.isFargate &&
            <ContainerInstanceStatus instance={item}/>
        }

        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
            <Box variant="awsui-key-label">
                {capitalize(item.containerInstanceId)}
            </Box>
        </div>

        {!item.isFargate &&
            <CustomTooltip id={item.containerInstanceId} place={'bottom-center'}>
            <KeyValuePairs columns={2} minColumnWidth={70} items={[
                {
                    label: 'Status',
                    value: <ContainerInstanceStatus instance={item} includeLabel={true} />,
                },
                {label: 'Health status', value: <HealthStatus status={item.healthStatus} />},
                {
                    label: 'Tasks',
                    value: (
                        <SpaceBetween direction={'horizontal'} size={'m'}>
                            <SpaceBetween direction={'horizontal'} size={'xs'}>
                                Running
                                <Badge color={'green'}>{item.runningTasksCount}</Badge>
                            </SpaceBetween>

                            <SpaceBetween direction={'horizontal'} size={'xs'}>
                                Pending
                                <Badge>{item.pendingTasksCount}</Badge>
                            </SpaceBetween>
                        </SpaceBetween>
                    )
                },

                {
                    label: 'Capacity provider',
                    value: item.capacityProviderName,
                },
                {
                    label: 'EC2 Instance',
                    value: (
                        <TextContent>
                            <ul>
                                <li>Instance Id: {item.ec2Instance.instanceId}</li>
                                <li>Instance type: {item.ec2Instance.instanceType}</li>
                                <li>Architecture: {item.ec2Instance.architecture}</li>
                                <li>Instance lifecycle: {item.ec2Instance.instanceLifecycle}</li>
                            </ul>
                        </TextContent>
                    )
                },
                {
                    label: 'Placement',
                    value: (
                        <TextContent>
                            <ul>
                                <li>Availability Zone: {item.ec2Instance.availabilityZone}</li>
                                <li>VPC: {item.ec2Instance.vpcId}</li>
                                <li>Subnet: {item.ec2Instance.subnetId}</li>
                            </ul>
                        </TextContent>
                    )
                },
                {
                    label: 'Registered at',
                    value: formatDate(item.registeredAt),
                },
            ]}/>
        </CustomTooltip>
        }
    </div>
)

const Badges = ({item}) => (
    <SpaceBetween direction={'horizontal'} size={'xs'}>
        {!item.isFargate && <AzBadge item={item}/>}
        {item.ec2Instance?.isGraviton && <GravitonBadge/>}
        {item.isFargate && <Badge color={'blue'}>Serverless</Badge>}
        {(item.isSpot || item.ec2Instance?.instanceLifecycle === 'spot') && <SpotBadge />}
    </SpaceBetween>
)

const Usage = ({item}) => (
    <div style={{display: 'flex', flexDirection: 'row', gap: '4px', alignItems: 'center'}}>
        <div data-tooltip-id={`cpu-${item.containerInstanceId}`}>
            <ResourceBar
                label='CPU'
                used={item.resources.CPU.registered - item.resources.CPU.remaining}
                total={item.resources.CPU.registered}
            />
        </div>

        <div data-tooltip-id={`mem-${item.containerInstanceId}`}>
            <ResourceBar
                label='MEM'
                used={item.resources.MEMORY.registered - item.resources.MEMORY.remaining}
                total={item.resources.MEMORY.registered}
            />
        </div>

        <CustomTooltip id={`cpu-${item.containerInstanceId}`} place={'bottom-start'}>
            <KeyValuePairs columns={1} items={[
                {label: 'Total CPU', value: formatCpu(item.resources.CPU.registered)},
                {label: 'Available CPU', value: formatCpu(item.resources.CPU.remaining)},
            ]}/>
        </CustomTooltip>

        <CustomTooltip id={`mem-${item.containerInstanceId}`} place={'bottom-start'}>
            <KeyValuePairs columns={1} items={[
                {label: 'Total memory', value: formatMemory(item.resources.MEMORY.registered)},
                {label: 'Available memory', value: formatMemory(item.resources.MEMORY.remaining)},
            ]}/>
        </CustomTooltip>
    </div>
)

const Tasks = ({item}) => (
    <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        maxHeight: '160px',
        overflowY: 'auto',
        padding: '4px',
        gap: '4px',
        alignContent: 'flex-start'
    }}>
        <AnimatePresence mode="popLayout">
            {item.tasks.map(task => (
                <>
                    <motion.div
                        key={task.taskArn}
                        layout
                        data-tooltip-id={task.taskArn}
                        data-containers={JSON.stringify(task.containers.map(c => c.name))}
                        data-resource-type={'task'}
                        className={`task-status-${task.lastStatus}`}
                        initial={{ scale: 0.2 }}
                        animate={{ scale: 1 }}
                        exit={{
                            opacity: 0,
                            scale: 0,
                            transition: { duration: 0.15, ease: "easeIn" }
                        }}
                        transition={{
                            duration: 0.25,
                            ease: "easeOut",
                            layout: { duration: 0.2, ease: "easeOut" }
                        }}
                        style={{
                            width: '20px',
                            height: '20px',
                            background: getTaskColor(task, 0.15),
                            borderRadius: '4px',
                            border: `2px solid ${getTaskColor(task)}`,
                            overflow: 'hidden',
                            cursor: 'pointer'
                        }}
                    />

                    <CustomTooltip id={task.taskArn} place={'bottom-middle'}>
                        <SpaceBetween direction={'vertical'} size={'m'}>
                            <>
                                <Box variant={'h3'}>Task overview</Box>
                                <KeyValuePairs columns={2} items={[
                                    {label: 'Id', value: task.taskArn.split('/')[2]},

                                    ...(task.isFargate ? [
                                        {label: 'Platform', value: `${task.platformFamily} ${task.platformVersion}`},
                                    ] : [
                                        {label: 'Launch type', value: task.launchType}
                                    ]),

                                    {label: 'Last status', value: <TaskStatus status={task.lastStatus} />},
                                    {label: 'Desired status', value: <TaskStatus status={task.desiredStatus} />},
                                    {label: 'CPU', value: formatCpu(task.cpu)},
                                    {label: 'Memory', value: formatMemory(task.memory)},
                                    {label: 'Created at', value: formatDate(task.createdAt)},
                                    {label: 'Started at', value: formatDate(task.startedAt)}
                                ]}/>
                            </>

                            <>
                                <Box variant={'h3'}>Containers</Box>
                                <KeyValuePairs columns={2} items={
                                    task.containers.map(container => ({
                                        label: container.name,
                                        value: (
                                            <TextContent>
                                                <ul>
                                                    <li>Last status: <TaskStatus status={container.lastStatus}/></li>
                                                    <li>Health status: <TaskStatus status={container.healthStatus}/></li>
                                                    <li>CPU: {formatCpu(container.cpu ?? 0)}</li>
                                                    <li>Memory: {formatMemory(container.memory ?? 0)}</li>
                                                </ul>
                                            </TextContent>
                                        )
                                    }))
                                }/>
                            </>
                        </SpaceBetween>
                    </CustomTooltip>
                </>
            ))}
        </AnimatePresence>
    </div>
)

export const ContainerInstance = ({item}) => (
    <AnimatePresence mode="popLayout">
        <motion.div
            key={item.containerInstanceId}
            className={`ci-status-${item.status}`}
            initial={{ scale: 0.75 }}
            animate={{ scale: 1 }}
            exit={{
                opacity: 0,
                scale: 0,
                transition: { duration: 0.15, ease: "easeIn" }
            }}
            transition={{
                duration: 0.15,
                ease: "easeOut",
                layout: { duration: 0.2, ease: "easeOut" }
            }}
            style={{
                border: `1px solid ${getContainerInstanceColor(item)}`,
                borderRadius: '16px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            <SpaceBetween direction={'vertical'} size={'s'}>
                <Header item={item} />
                <Badges item={item} />

                <div style={{display: 'flex', flexDirection: 'row', gap: '12px'}}>
                    {!item.isFargate && <Usage item={item} />}

                    <Tasks item={item} />
                </div>
            </SpaceBetween>
        </motion.div>
    </AnimatePresence>
)