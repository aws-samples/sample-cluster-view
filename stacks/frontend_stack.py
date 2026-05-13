import zipfile
import os

from aws_cdk import (
    NestedStack,
    aws_apigateway as apig,
    aws_codecommit as codecommit,
)
from constructs import Construct
from reusable_components import *


class FrontEndStack(NestedStack):
    WS_CONNECTIONS_TABLE_NAME = 'ClusterViewWebSocketConnections'

    @staticmethod
    def zip_web_app_code(source_dir: str, output_path: str, excludes: list[str] = None, exclude_files: list[str] = None):
        excludes = excludes or []
        exclude_files = exclude_files or []

        with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as zf:
            for root, dirs, files in os.walk(source_dir):
                dirs[:] = [d for d in dirs if d not in excludes]

                for file in files:
                    if file not in exclude_files:
                        abs_path = os.path.join(root, file)
                        arc_path = os.path.relpath(abs_path, source_dir)

                        zf.write(abs_path, arc_path)

    def __init__(self, scope: Construct, construct_id: str, compute_stack, **kwargs) -> None:
        super().__init__(scope, construct_id, **kwargs)

        web_app_path = os.path.join(os.path.dirname(__file__), "../assets/web_app")

        self.zip_web_app_code(
            web_app_path, f'{web_app_path}.zip',
            excludes=['.idea', 'node_modules', '.git', 'build'],
            exclude_files=['.DS_Store', 'package-lock.json', '.env']
        )

        repository = codecommit.Repository(
            self, 'Repository',
            repository_name='cluster-view-ui',
            code=codecommit.Code.from_zip_file(
                file_path=f"{web_app_path}.zip",
                branch="main"
            )
        )

        web_app = WebAppPattern(
            self, 'WebApp',
            props=WebAppPatternProps(
                app_name='ClusterView',
                user_pool_name='ClusterView',
                user_pool_domain_prefix='cluster-view',
                user_pool_client_name='WebAppClient',
                code_provider=CodeCommitSourceCodeProvider(
                    repository=repository,
                ),
                api_name='ClusterViewApi',
                api_key_name='ClusterViewApiKey',
                deploy_test_endpoint=False,
            )
        )

        websocket = WebSocketPattern(
            self, 'WebSocketPattern',
            props=WebSocketPatternProps(
                user_pool_id=web_app.user_pool_id,
                user_pool_client_id=web_app.user_pool_client_id,
                api_name='ClusterViewWebSocketApi',
                connections_table_name=self.WS_CONNECTIONS_TABLE_NAME
            )
        )

        WafPattern(
            self, 'WafPattern',
            props=WafPatternProps(
                resource_mappings={
                    web_app.app.arn: WafPatternProps.AclProps(
                        acl_name='ClusterViewWebAcl',
                        scope='CLOUDFRONT',
                    ),
                    web_app.api.deployment_stage.stage_arn: WafPatternProps.AclProps(
                        acl_name='ClusterViewRestApiAcl',
                        scope='REGIONAL',
                        acl_rules=[
                            'AWSManagedRulesCommonRuleSet',
                            'AWSManagedRulesKnownBadInputsRuleSet',
                            'AWSManagedRulesAmazonIpReputationList',
                        ]
                    )
                }
            )
        )

        self.web_app_domain = f'https://main.{web_app.app.default_domain}'
        web_app.app.add_environment('REACT_APP_WSS_URL', websocket.wss_url)

        clusters_resource = web_app.api.root.add_resource('clusters')
        cluster_detail_resource = clusters_resource.add_resource('{name}')

        clusters_resource.add_method(
            'GET',
            integration=apig.LambdaIntegration(
                handler=compute_stack.func_list_clusters
            ),
            authorizer=web_app.api_authorizer,
            api_key_required=False
        )

        cluster_detail_resource.add_method(
            'GET',
            integration=apig.LambdaIntegration(
                handler=compute_stack.func_bootstrap_cluster_view
            ),
            authorizer=web_app.api_authorizer,
            api_key_required=False
        )
