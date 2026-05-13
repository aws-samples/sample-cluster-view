from aws_cdk import (
    Stack,
    CfnOutput,
    Environment
)
from constructs import Construct
from .compute_stack import ComputeStack
from .ecs_event_forwarder import ECSEventForwarderStack, ECSEventForwarderProps
from .frontend_stack import FrontEndStack
from .events_stack import EventsStack


class MainStack(Stack):
    def __init__(self, scope: Construct, construct_id: str, props: ECSEventForwarderProps=None, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        compute_stack = ComputeStack(self, 'ComputeStack')
        frontend_stack = FrontEndStack(self, 'FrontEndStack', compute_stack=compute_stack)
        events_stack = EventsStack(self, 'EventsStack', compute_stack=compute_stack)

        if props:
            for region_config in props.clusters_by_region:
                ECSEventForwarderStack(
                    scope, f'EcsEventForwarderStack-{region_config.region}',
                    env=Environment(account=self.account, region=region_config.region),
                    central_bus_arn=events_stack.central_bus_arn,
                    clusters_to_monitor=region_config.cluster_names
                )

        CfnOutput(self, 'WebAppDomain', value=frontend_stack.web_app_domain)
