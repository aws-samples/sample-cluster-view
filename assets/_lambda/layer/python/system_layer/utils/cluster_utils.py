import re
import boto3

CLUSTER_FIELDS = {'clusterName', 'status', 'runningTasksCount', 'pendingTasksCount', 'activeServicesCount', 'clusterArn'}
CONTAINER_INSTANCE_FIELDS = {'version', 'status', 'runningTasksCount', 'pendingTasksCount', 'ec2InstanceId', 'capacityProviderName', 'registeredAt', 'containerInstanceArn'}
TASK_FIELDS = {'taskArn', 'desiredStatus', 'lastStatus', 'healthStatus', 'cpu', 'memory', 'capacityProviderName', 'startedAt', 'createdAt', 'launchType', 'platformFamily', 'platformVersion', 'containerInstanceArn'}
CONTAINER_FIELDS = {'name', 'image', 'lastStatus', 'healthStatus', 'cpu', 'memory'}


def _extract_fargate_task_properties(fields):
    for attachment in fields.get('attachments', []):
        if attachment['type'] == 'ElasticNetworkInterface':
            details = {d['name']: d['value'] for d in attachment.get('details', [])}

            return {
                'privateIpv4Address': details.get('privateIPv4Address', '-'),
                'subnetId': details.get('subnetId', '-'),
                'vpcId': details.get('vpcId', '-')
            }

    return {}


def _describe_ec2_instance(region, instance_id):
    client = boto3.client('ec2', region_name=region)

    try:
        reservations = client.describe_instances(
            InstanceIds=[instance_id]
        ).get('Reservations', [])
    except client.exceptions.ClientError:
        return {}

    if not reservations or not reservations[0].get('Instances'):
        return {}

    return reservations[0]['Instances'][0]


def init_cluster(fields):
    return {field: fields.get(field, '-') for field in CLUSTER_FIELDS}


def init_task(fields):
    is_fargate = fields.get('launchType') == 'FARGATE'
    field_defaults = {'healthStatus': 'UNKNOWN', 'memory': 0}

    task = {field: fields.get(field, '-') for field in TASK_FIELDS}
    task['isFargate'] = is_fargate
    task['containers'] = [
        {field: c.get(field, '-' if field not in field_defaults else field_defaults[field]) for field in CONTAINER_FIELDS}
        for c in fields.get('containers', [])
    ]

    if is_fargate:
        task['FargateConfiguration'] = _extract_fargate_task_properties(fields)
        task['containerInstanceArn'] = task.get('capacityProviderName', '-')

    return task


def init_container_instance(fields, fetch_ec2_instance_fields=False, region=None):
    if fetch_ec2_instance_fields and not region:
        raise ValueError("region is required when fetch_ec2_instance_fields=True")

    resources = {'CPU': {}, 'MEMORY': {}}
    arn = fields.get('containerInstanceArn', '-')

    # Extract registered resources
    for resource in fields.get('registeredResources', []):
        if resource['name'] in resources:
            resources[resource['name']]['registered'] = resource['integerValue']

    # Extract remaining resources
    for resource in fields.get('remainingResources', []):
        if resource['name'] in resources:
            resources[resource['name']]['remaining'] = resource['integerValue']

    additional_props = {
        'resources': resources,
        'containerInstanceId': arn.split('/')[-1],
        'healthStatus': fields.get('healthStatus', {}).get('overallStatus', 'INSUFFICIENT_DATA'),
        'isFargate': False
    }

    # Retrieve associated EC2 instance's fields
    if fetch_ec2_instance_fields:
        ec2_fields = _describe_ec2_instance(region, fields['ec2InstanceId'])
        additional_props.update(hydrate_container_instance_ec2_fields(ec2_fields))

    return {
        field: fields.get(field, '-') for field in CONTAINER_INSTANCE_FIELDS
    } | additional_props


def hydrate_container_instance_ec2_fields(ec2_fields):
    def is_graviton(instance_type: str) -> bool:
        parts = instance_type.lower().split(".")

        if len(parts) < 2:
            return False

        family = parts[0]

        return bool(re.search(r'g[dnz]?$', family))

    return {
        'ec2Instance': {
            'instanceId': ec2_fields.get('InstanceId', '-'),
            'architecture': ec2_fields.get('Architecture', '-'),
            'instanceLifecycle': ec2_fields.get('InstanceLifecycle', 'on-demand'),
            'instanceType': ec2_fields.get('InstanceType', '-'),
            'availabilityZone': ec2_fields.get('Placement', {}).get('AvailabilityZone', '-'),
            'platform': ec2_fields.get('Platform', '-'),
            'subnetId': ec2_fields.get('SubnetId', '-'),
            'vpcId': ec2_fields.get('VpcId', '-'),
            'isGraviton': is_graviton(ec2_fields.get('InstanceType', '-'))
        }
    }
