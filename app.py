#!/usr/bin/env python3
import aws_cdk as cdk

from fruitharvest_cdk.network_stack import NetworkStack
from fruitharvest_cdk.storage_stack import StorageStack
from fruitharvest_cdk.backend_stack import BackendStack
from fruitharvest_cdk.frontend_stack import FrontendStack

app = cdk.App()

account = app.node.try_get_context("account") or None
region = app.node.try_get_context("region") or "ap-southeast-1"

env = cdk.Environment(
    account=account or None,
    region=region,
)

backend_repo_url = app.node.try_get_context("backendRepoUrl") or "https://github.com/YOUR_USERNAME/YOUR_BACKEND_REPO.git"
backend_repo_branch = app.node.try_get_context("backendRepoBranch") or "main"
certificate_arn = app.node.try_get_context("certificateArn")
api_domain_name = app.node.try_get_context("apiDomainName")
frontend_viewer_protocol_policy = app.node.try_get_context("frontendViewerProtocolPolicy") or "redirect-to-https"

network = NetworkStack(
    app,
    "FruitHarvestNetworkStack",
    env=env,
)

storage = StorageStack(
    app,
    "FruitHarvestStorageStack",
    env=env,
)

backend = BackendStack(
    app,
    "FruitHarvestBackendStack",
    env=env,
    vpc=network.vpc,
    image_bucket=storage.image_bucket,
    products_table=storage.products_table,
    inventory_table=storage.inventory_table,
    idempotency_table=storage.idempotency_table,
    backend_repo_url=backend_repo_url,
    backend_repo_branch=backend_repo_branch,
    certificate_arn=certificate_arn,
    api_domain_name=api_domain_name,
)

FrontendStack(
    app,
    "FruitHarvestFrontendStack",
    env=env,
    api_url=backend.api_url,
    viewer_protocol_policy=frontend_viewer_protocol_policy,
)

app.synth()
