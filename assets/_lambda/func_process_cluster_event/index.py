from libs_finder import *


def _process_task_change(event):
    payload = {'action': ''}
    task = init_task(event['detail'])

    if task['lastStatus'] == 'STOPPED':
        payload['action'] = 'REMOVE_TASK'
        payload['taskArn'] = task['taskArn']
    else:
        payload['action'] = 'UPSERT_TASK'
        payload['task'] = task

    return payload


def _process_container_instance_change(event):
    payload = {'action': ''}
    container_instance = init_container_instance(event['detail'], True, event['region'])

    if container_instance['status'] == 'INACTIVE':
        payload['action'] = 'REMOVE_CONTAINER_INSTANCE'
        payload['containerInstanceArn'] = container_instance['containerInstanceArn']
    else:
        payload['action'] = 'UPSERT_CONTAINER_INSTANCE'
        payload['containerInstance'] = container_instance

    return payload


@cors_enabler
@error_handler
def handler(event, context):
    detail_type = event.get('detail-type')

    if detail_type == 'ECS Task State Change':
        payload = _process_task_change(event)
        ws_wrapper.broadcast_message(payload)
    elif detail_type == 'ECS Container Instance State Change':
        payload = _process_container_instance_change(event)
        ws_wrapper.broadcast_message(payload)

    return {'statusCode': 200}
