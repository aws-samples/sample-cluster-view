import aws_cdk as cdk
import cdk_nag

from aws_cdk import Aspects
from stacks.ecs_event_forwarder import ECSEventForwarderProps
from stacks.main import MainStack


app = cdk.App()

"""
Example 1: Deploy the monitoring solution without real-time updates based on Event Bridge events
"""
# MainStack(app, "ClusterView")

"""
Example 2: Deploy the monitoring solution with real-time updates for all clusters in a particular region
"""
# MainStack(app, "ClusterView", ECSEventForwarderProps(
#     clusters_by_region=[
#         ECSEventForwarderProps.ClustersByRegion(
#             region='us-east-1',
#         )
#     ]
# ))

"""
Example 3: Deploy the monitoring solution with a mixed real-time monitoring configuration across regions
"""
# MainStack(app, "ClusterView", ECSEventForwarderProps(
#     clusters_by_region=[
#         ECSEventForwarderProps.ClustersByRegion(
#             region='us-east-1',
#             cluster_names=[
#                 'dummy_name_1',
#                 'dummy_name_2',
#             ]
#         ),
#         ECSEventForwarderProps.ClustersByRegion(
#             region='us-east-2'
#         )
#     ]
# ))


MainStack(app, "ClusterView", ECSEventForwarderProps(
    clusters_by_region=[
        ECSEventForwarderProps.ClustersByRegion(
            region='us-east-1',
            cluster_names=['UrlShortener']
        )
    ]
))

Aspects.of(app).add(cdk_nag.AwsSolutionsChecks(reports=True, verbose=True))

app.synth()
