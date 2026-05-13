from aws_cdk import (
    aws_events as events,
    aws_events_targets as targets,
    aws_iam as iam,
    Stack
)
from constructs import Construct
from dataclasses import dataclass
from typing import List, Optional
from stacks.events_stack import EventsStack


@dataclass
class ECSEventForwarderProps:
    """
    Configuration properties for the ECS Event Forwarder stack.

    Attributes:
        clusters_by_region: List of region/cluster configurations to monitor.
            Each entry specifies a region and an optional list of cluster names.
            If the list is empty, all regions' clusters are monitored.
    """

    @dataclass
    class ClustersByRegion:
        """
        Specifies which ECS clusters to monitor within a given AWS region.

        Attributes:
            region: The AWS region identifier (e.g. ``"eu-west-1"``).
            cluster_names: Explicit list of ECS cluster names to monitor
                in this region. If ``None``, **all clusters** in the region
                are monitored.
        """

        region: str
        cluster_names: Optional[List[str]] = None

    clusters_by_region: List[ClustersByRegion]


class ECSEventForwarderStack(Stack):
    def __init__(self, scope: Construct, construct_id: str, central_bus_arn, clusters_to_monitor=None, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        def create_rule(rule_id, detail_type):
            event_pattern_kwargs = {
                'source': ['aws.ecs'],
                'detail_type': [detail_type],
                'detail': {}
            }

            if clusters_to_monitor:
                event_pattern_kwargs['detail'] = {
                    'clusterArn': [
                        f'arn:aws:ecs:{self.region}:{self.account}:cluster/{cluster}'
                        for cluster in clusters_to_monitor
                    ]
                }
            else:
                event_pattern_kwargs.pop('detail')

            return events.Rule(
                self, rule_id,
                event_pattern=events.EventPattern(**event_pattern_kwargs)
            )

        central_bus = events.EventBus.from_event_bus_arn(self, "CentralBus", central_bus_arn)

        forwarder_role = iam.Role(
            self, "ForwarderRole",
            assumed_by=iam.ServicePrincipal("events.amazonaws.com"),
            inline_policies={
                "AllowCrossRegionPutEvents": iam.PolicyDocument(
                    statements=[
                        iam.PolicyStatement(
                            effect=iam.Effect.ALLOW,
                            actions=["events:PutEvents"],
                            resources=[central_bus_arn],
                        )
                    ]
                )
            }
        )

        for rule_id, detail_type in EventsStack.ECS_RULES:
            rule = create_rule(rule_id, detail_type)
            rule.add_target(targets.EventBus(central_bus, role=forwarder_role))
