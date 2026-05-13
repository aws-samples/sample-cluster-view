import boto3

from itertools import islice
from libs_finder import *

BATCH_SIZE = 100
CLUSTER_FIELDS = {'clusterName', 'status', 'runningTasksCount', 'pendingTasksCount', 'activeServicesCount', 'clusterArn'}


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
def _list_clusters(list_clusters_paginator):
    response = list_clusters_paginator.paginate()
    return list(response.search('clusterArns[]'))


def _describe_clusters(ecs_client, arns):
    clusters = []

    for batch in _batched(arns):
        response = ecs_client.describe_clusters(clusters=batch)

        for c in response.get('clusters', []):
            clusters.append({field: c[field] for field in CLUSTER_FIELDS})

    return clusters


# --- ENTRY POINT ------------------------------------------- #
@cors_enabler
@error_handler
def handler(event, context):
    params = event.get('queryStringParameters') or {}
    region = params.get('region', boto3.session.Session().region_name)

    ec2_client, ecs_client = _get_clients(region)
    list_clusters_paginator = ecs_client.get_paginator('list_clusters')

    cluster_arns = _list_clusters(list_clusters_paginator)
    clusters = _describe_clusters(ecs_client, cluster_arns)

    return {
        'statusCode': 200,
        'body': json.dumps(clusters, default=str)
    }


if __name__ == '__main__':
    response = handler({}, None)
    print(response)
