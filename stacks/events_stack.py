from aws_cdk import (
    aws_events as events,
    aws_events_targets as targets,
    NestedStack,
    aws_iam as iam,
)
from constructs import Construct


class EventsStack(NestedStack):
    ECS_RULES = [
        ("EcsTaskStateChange", "ECS Task State Change"),
        ("EcsInstanceStateChange", "ECS Container Instance State Change"),
    ]

    def __init__(self, scope: Construct, construct_id: str, compute_stack, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        central_bus = events.EventBus(self, "EcsCentralBus", event_bus_name="ecs-events-central-bus")
        central_bus.add_to_resource_policy(
            iam.PolicyStatement(
                sid="AllowSpokeRegionsPutEvents",
                effect=iam.Effect.ALLOW,
                principals=[iam.AccountPrincipal(self.account)],
                actions=["events:PutEvents"],
                resources=[central_bus.event_bus_arn],
            )
        )

        for rule_id, detail_type in self.ECS_RULES:
            rule = events.Rule(
                self, rule_id,
                event_bus=central_bus,
                event_pattern=events.EventPattern(
                    source=["aws.ecs"],
                    detail_type=[detail_type],
                ),
            )
            rule.add_target(targets.LambdaFunction(compute_stack.func_process_cluster_event))

        self.central_bus_arn = f"arn:aws:events:{self.region}:{self.account}:event-bus/{central_bus.event_bus_name}"
