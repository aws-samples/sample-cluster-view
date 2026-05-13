from itertools import islice
from libs_finder import *

BATCH_SIZE = 100


# --- HELPERS ----------------------------------------------- #
def _get_clients(region):
    ec2 = boto3.client('ec2', region_name=region)
    ecs = boto3.client('ecs', region_name=region)

    return ec2, ecs


def _batched(iterable, n=BATCH_SIZE):
    it = iter(iterable)

    while batch := list(islice(it, n)):
        yield batch


# --- BOTO3 OPERATIONS -------------------------------------- #
def _describe_cluster(ecs_client, cluster_name):
    clusters = ecs_client.describe_clusters(clusters=[cluster_name]).get('clusters', [])

    return init_cluster(clusters[0]) if clusters else None


def _list_task_arns(cluster, list_tasks_paginator):
    response = list_tasks_paginator.paginate(cluster=cluster)
    return list(response.search('taskArns[]'))


def _describe_tasks(ecs_client, cluster, arns):
    tasks = {}

    for batch in _batched(arns, 100):
        response = ecs_client.describe_tasks(cluster=cluster, tasks=batch)

        for t in response.get('tasks', []):
            task = init_task(t)
            ci_arn = task['containerInstanceArn']

            if ci_arn not in tasks:
                tasks[ci_arn] = []

            tasks[ci_arn].append(task)

    return tasks


def _list_container_instance_arns(list_container_instances_paginator, cluster):
    response = list_container_instances_paginator.paginate(cluster=cluster)
    return list(response.search('containerInstanceArns[]'))


def _describe_container_instances(ecs_client, ec2_client, cluster, arns):
    instances = {}
    ec2_to_ci_map = {}

    # Fetch container instance contents
    for batch in _batched(arns):
        response = ecs_client.describe_container_instances(cluster=cluster, containerInstances=batch)

        for ci in response.get('containerInstances', []):
            container_instance = init_container_instance(ci)
            instances[ci['containerInstanceArn']] = container_instance
            ec2_to_ci_map[container_instance['ec2InstanceId']] = ci['containerInstanceArn']

    # Fetch EC2 instance contents
    for batch in _batched(ec2_to_ci_map.keys()):
        response = ec2_client.describe_instances(InstanceIds=batch)

        for reservation in response.get('Reservations', []):
            for ec2_fields in reservation.get('Instances', []):
                ci_arn = ec2_to_ci_map[ec2_fields['InstanceId']]
                instances[ci_arn].update(hydrate_container_instance_ec2_fields(ec2_fields))
                instances[ci_arn].pop('ec2InstanceId', None)

    # Convert to list
    return sorted([
        fields for _, fields in instances.items()
    ], key=lambda k: k['registeredAt'])


def _add_fargate_nodes_if_needed(tasks, container_instances):
    for fargate_node in {'FARGATE', 'FARGATE_SPOT'}:
        if fargate_node in tasks:
            container_instances.append({
                'containerInstanceArn': fargate_node,
                'containerInstanceId': fargate_node,
                'capacityProviderName': fargate_node,
                'isFargate': True,
                'isSpot': fargate_node == 'FARGATE_SPOT'
            })


# --- ENTRY POINT ------------------------------------------- #
@cors_enabler
@error_handler
def handler(event, context):
    params = event.get('queryStringParameters') or {}
    region = params.get('region', boto3.session.Session().region_name)
    cluster_name = event.get('pathParameters', {}).get('name', '')

    ec2_client, ecs_client = _get_clients(region)
    list_container_instances_paginator = ecs_client.get_paginator('list_container_instances')
    list_tasks_paginator = ecs_client.get_paginator('list_tasks')

    # 1: Fetch cluster
    cluster = _describe_cluster(ecs_client, cluster_name)

    if cluster is None:
        raise RequestError.not_found()

    # 2: fetch arns of cluster's container instances
    container_instance_arns = _list_container_instance_arns(list_container_instances_paginator, cluster_name)

    # 3: Fetch container instance contents
    container_instances = _describe_container_instances(ecs_client, ec2_client, cluster_name, container_instance_arns)

    # 4: fetch arns of tasks in the cluster
    task_arns = _list_task_arns(cluster_name, list_tasks_paginator)

    # 5: Fetch cluster tasks and map them to their corresponding container instance
    tasks = _describe_tasks(ecs_client, cluster_name, task_arns)
    _add_fargate_nodes_if_needed(tasks, container_instances)

    for ci in container_instances:
        ci['tasks'] = sorted(tasks.get(ci['containerInstanceArn'], []), key=lambda k: k['createdAt'])

    cluster['containerInstances'] = container_instances

    return {
        'statusCode': 200,
        'body': json.dumps(cluster, default=str),
    }


if __name__ == '__main__':
    response = handler({'pathParameters': {'name': 'UrlShortener'}}, None)
    print(json.dumps(json.loads(response['body']), indent=2))
