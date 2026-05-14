# Cluster view

> A live, spatial monitoring panel for Amazon ECS. See task placement across all your clusters and regions at a glance — container instances, capacity providers, AZ distribution, and resource utilisation, all in one view.

![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-green)
![CDK: Python](https://img.shields.io/badge/AWS_CDK-Python-blue)
![React](https://img.shields.io/badge/frontend-React_%2B_Framer_Motion-61DAFB)
![Launch types](https://img.shields.io/badge/ECS-EC2_%2B_Fargate-orange)

## What is this?

Cluster view is the ECS equivalent of [kube-ops-view](https://codeberg.org/hjacobs/kube-ops-view). It gives you a single, always-live panel showing exactly where your tasks are running across every container instance in your cluster — colour-coded by availability zone, with animated transitions as tasks launch, move, and stop.

It works across multiple clusters and multiple regions from a single deployment.

![Panel](assets/panel.png)

## Features

- **Spatial cluster view** — container instances laid out by AZ with colour-coded boundaries
- **Real-time updates** — EventBridge → WebSocket pipeline pushes task state changes the moment they happen
- **EC2 + Fargate** — EC2 instances show bin-packed task grids; Fargate tasks rendered as a virtual pool per AZ
- **Fargate Spot awareness** — spot tasks visually distinguished with an interruption indicator
- **Animated transitions** — tasks slide, fade in on launch, and shrink out on eviction using Framer Motion layout animations
- **Resource bars** — animated CPU and memory reservation bars per container instance, updated from CloudWatch
- **Hover detail** — task ARN, definition, status, CPU/memory reservation, and stop reason on hover
- **Multi-region** — switch between regions and clusters from a single panel
- **One-command deploy** — a single CDK stack deploys everything: EventBridge rules, backend, and frontend on CloudFront

## Quick start

Requires AWS CDK and Python 3.11+.

```bash
# Clone and install
git clone https://github.com/aws-samples/sample-cluster-view
cd sample-cluster-view
pip install -r requirements.txt

# Bootstrap CDK (first time only)
cdk bootstrap

# Deploy
cdk deploy --all
```

> After deploying, create a user in the **ClusterView** Cognito user pool, then add the value of the `ClusterView.WebAppDomain` 
> CDK output to the list of allowed callback and sign-out URLs in the **WebAppClient** app client.

You can now open the `ClusterView.WebAppDomain` URL and log in.

## Deployment options

The solution supports three deployment configurations depending on how much
of your cluster footprint you want to monitor in real time.
You define the configuration in `app.py`.

### Example 1 — no real-time updates

Deploys the panel without any EventBridge integration. Cluster state is
fetched on load only, with no live updates.

```python
MainStack(app, "ClusterView")
```

Useful for a quick read-only snapshot, or if you want to add the EventBridge
wiring manually later.

### Example 2 — all clusters in a region

Monitors every cluster in a given region. EventBridge rules are created without
a cluster filter, so any new cluster you add to that region is automatically
picked up with no CDK changes required.

```python
MainStack(app, "ClusterView", ECSEventForwarderProps(
    clusters_by_region=[
        ECSEventForwarderProps.ClustersByRegion(
            region='us-east-1',
        )
    ]
))
```

### Example 3 — specific clusters across multiple regions

Targets named clusters explicitly, across as many regions as you need. Each
`ClustersByRegion` entry can either name specific clusters or omit
`cluster_names` to cover the whole region — you can mix both styles in the
same deployment.

```python
MainStack(app, "ClusterView", ECSEventForwarderProps(
    clusters_by_region=[
        ECSEventForwarderProps.ClustersByRegion(
            region='us-east-1',
            cluster_names=[
                'dummy_name_1',
                'dummy_name_2',
            ]
        ),
        ECSEventForwarderProps.ClustersByRegion(
            region='us-east-2'     # all clusters in this region
        )
    ]
))
```

This is the recommended configuration for production, where you typically
want full visibility across regions but may want to exclude dev or staging
clusters from the panel.

## Architecture

![architecture](assets/architecture.png)

**EventBridge rules** cover two event types per cluster:

| Rule | Detail type | Purpose |
|---|---|---|
| Task state | `ECS Task State Change` | Task launch, placement, stop, eviction |
| Instance state | `ECS Container Instance State Change` | EC2 registration, drain, deregistration |

**Multi-region** is handled by deploying one `ECSEventForwarderStack` stack per chosen region, all forwarding to a central Event Bridge bus.

## Tech stack

| Layer | Technology |
|---|---|
| Infrastructure | AWS CDK (Python) — EventBridge, SQS, Lambda, API Gateway WebSocket, CloudFront |
| Frontend | React, Cloudscape Design System (app shell + chrome) |
| Animations | Framer Motion — `AnimatePresence` + `layout` for task enter/exit/reflow |
| State | Zustand — WebSocket event stream patches a shared cluster state tree |
| Hover tooltips | @visx/tooltip for in-canvas task detail panels |
| AZ colours | d3-scale ordinal palette |
