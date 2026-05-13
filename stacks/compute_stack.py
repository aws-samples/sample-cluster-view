from aws_cdk import (
    NestedStack,
    aws_lambda as _lambda,
    aws_logs as logs,
    aws_iam as iam,
    Duration,
    RemovalPolicy,
)
from constructs import Construct
from cdk_nag import NagSuppressions
from stacks.frontend_stack import FrontEndStack


class ComputeStack(NestedStack):
    _RUNTIME = _lambda.Runtime.PYTHON_3_14
    _ARCH = _lambda.Architecture.ARM_64
    _PATH = 'assets/_lambda'

    def __init__(self, scope: Construct, construct_id: str, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        self._layer = _lambda.LayerVersion(
            self, 'SystemLayer',
            layer_version_name='SystemLayer',
            compatible_architectures=[self._ARCH],
            compatible_runtimes=[self._RUNTIME],
            code=_lambda.Code.from_asset(f'{self._PATH}/layer')
        )

        self.func_bootstrap_cluster_view = _lambda.Function(
            self, 'FuncBootstrapClusterView',
            function_name='bootstrap_cluster_view',
            handler='index.handler',
            runtime=self._RUNTIME,
            architecture=self._ARCH,
            code=_lambda.Code.from_asset(f'{self._PATH}/func_bootstrap_cluster_view'),
            timeout=Duration.seconds(30),
            layers=[self._layer],
            log_group=logs.LogGroup(
                self,'FuncBootstrapClusterViewLogGroup',
                log_group_name='func_bootstrap_cluster_view',
                removal_policy=RemovalPolicy.DESTROY
            )
        )

        self.func_bootstrap_cluster_view.add_to_role_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                'ecs:ListClusters',
                'ecs:DescribeClusters',
                'ecs:ListContainerInstances',
                'ecs:DescribeContainerInstances',
                'ecs:ListTasks',
                'ecs:DescribeTasks',
                'ec2:DescribeInstances',
            ],
            resources=['*']
        ))

        self.func_list_clusters = _lambda.Function(
            self, 'FuncListClusters',
            function_name='list_clusters',
            handler='index.handler',
            runtime=self._RUNTIME,
            architecture=self._ARCH,
            code=_lambda.Code.from_asset(f'{self._PATH}/func_list_clusters'),
            timeout=Duration.seconds(30),
            layers=[self._layer],
            log_group=logs.LogGroup(
                self, 'FuncListClustersLogGroup',
                log_group_name='func_list_clusters',
                removal_policy=RemovalPolicy.DESTROY
            )
        )

        self.func_list_clusters.add_to_role_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                'ecs:ListClusters',
                'ecs:DescribeClusters'
            ],
            resources=['*']
        ))

        self.func_process_cluster_event = _lambda.Function(
            self, 'FuncProcessClusterEvent',
            function_name='process_cluster_event',
            handler='index.handler',
            runtime=self._RUNTIME,
            architecture=self._ARCH,
            code=_lambda.Code.from_asset(f'{self._PATH}/func_process_cluster_event'),
            timeout=Duration.seconds(30),
            layers=[self._layer],
            log_group=logs.LogGroup(
                self, 'FuncProcessClusterEventLogGroup',
                log_group_name='func_process_cluster_event',
                removal_policy=RemovalPolicy.DESTROY
            ),
            environment={
                'TABLE_CONNECTIONS': FrontEndStack.WS_CONNECTIONS_TABLE_NAME,
            }
        )

        self.func_process_cluster_event.add_to_role_policy(iam.PolicyStatement(
            actions=["execute-api:ManageConnections"],
            resources=["arn:aws:execute-api:*:*:*/@connections/*"]
        ))

        self.func_process_cluster_event.add_to_role_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=[
                'ec2:DescribeInstances',
            ],
            resources=['*']
        ))

        self.func_process_cluster_event.add_to_role_policy(iam.PolicyStatement(
            effect=iam.Effect.ALLOW,
            actions=["dynamodb:*"],
            resources=[
                f"arn:aws:dynamodb:{self.region}:{self.account}:table/{FrontEndStack.WS_CONNECTIONS_TABLE_NAME}",
                f"arn:aws:dynamodb:{self.region}:{self.account}:table/{FrontEndStack.WS_CONNECTIONS_TABLE_NAME}/*"
            ],
        ))

        NagSuppressions.add_stack_suppressions(
            self,
            [
                {"id": "AwsSolutions-IAM4", "reason": "Using AWS managed policies intentionally"},
                {"id": "AwsSolutions-IAM5", "reason": "Using wildcards intentionally to perform any read / write operations on the desired DynamoDB table."}
            ]
        )
