import {Badge, StatusIndicator} from "@cloudscape-design/components";
import {capitalize} from "./formatting";


export function getTaskColor(task, alpha=1.0) {
    if (task.healthStatus === 'UNHEALTHY') return `rgba(206, 51, 17, ${alpha})`
    else if (task.lastStatus === 'ACTIVATING' || task.lastStatus === 'RUNNING') return `rgba(0, 128, 47, ${alpha})`
    return `rgba(140, 140, 148, ${alpha})`
}


export function getContainerInstanceColor(ci) {
    if (ci.healthStatus === 'IMPAIRED') return '#db0000'
    return '#c6c6cd'
}


export const ClusterStatus = ({statusStr}) => {
    const statusMapping = {
        ACTIVE: 'success',
        PROVISIONING: 'loading',
        DEPROVISIONING: 'loading',
        FAILED: 'error',
        INACTIVE: 'stopped'
    }

    return (
        <StatusIndicator type={statusMapping[statusStr]}>
            {capitalize(statusStr)}
        </StatusIndicator>
    );
}


export const TaskStatus = ({status}) => {
    const statusMapping = {
        RUNNING: 'success',
        PENDING: 'pending',
        STOPPED: 'stopped',
        UNKNOWN: 'pending',

        ACTIVATING: 'loading',
        DEACTIVATING: 'loading',
        STOPPING: 'loading',
        PROVISIONING: 'loading',
        DEPROVISIONING: 'loading',
    }

    return (
        <StatusIndicator type={statusMapping[status]}>
            {capitalize(status)}
        </StatusIndicator>
    );
}

export const HealthStatus = ({status}) => {
    const statusMapping = {
        OK: 'success',
        IMPAIRED: 'error',
        INSUFFICIENT_DATA: 'pending',
        INITIALIZING: 'loading',
    }

    return (
        <StatusIndicator type={statusMapping[status]}>
            {capitalize(status)}
        </StatusIndicator>
    );
}


export const AzBadge = ({item}) => {
    const AZ_COLORS = {
        'a': { background: 'rgba(232, 93, 148, 1)'},
        'b': { background: 'rgba(0, 128, 47, 1)'},
        'c': { background: 'rgba(143, 60, 191, 1)'},
        'd': { background: 'rgba(206, 51, 17, 1)'},
        'e': { background: 'rgba(0, 114, 187, 1)'},
        'f': { background: 'rgba(0, 166, 166, 1)'},
    }

    const az = item.ec2Instance.availabilityZone.slice(-1)

    return (
        <Badge style={{root: AZ_COLORS[az]}}>{item.ec2Instance.availabilityZone}</Badge>
    )
}


export const GravitonBadge = () => (
    <Badge style={{root: {background: 'rgba(230, 138, 0, 1)'}}}>Graviton</Badge>
)


export const SpotBadge = () => (
    <Badge>Spot</Badge>
)


export const ContainerInstanceStatus = ({instance, includeLabel=false}) => {
    const statusMapping = {
        'REGISTERING': 'loading',
        'REGISTRATION_FAILED': 'error',
        'ACTIVE': 'success',
        'INACTIVE': 'pending',
        'DEREGISTERING': 'loading',
        'DRAINING': 'loading'
    }

    if (!includeLabel) return <StatusIndicator type={statusMapping[instance.status]}/>

    return <StatusIndicator type={statusMapping[instance.status]}>{capitalize(instance.status)}</StatusIndicator>
}