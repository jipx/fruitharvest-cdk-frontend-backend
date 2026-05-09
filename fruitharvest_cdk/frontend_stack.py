from aws_cdk import CfnOutput, RemovalPolicy, Stack
from aws_cdk import aws_cloudfront as cloudfront
from aws_cdk import aws_cloudfront_origins as origins
from aws_cdk import aws_s3 as s3
from constructs import Construct


class FrontendStack(Stack):
    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        api_url: str,
        viewer_protocol_policy: str = "redirect-to-https",
        **kwargs,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        frontend_bucket = s3.Bucket(
            self,
            "FrontendBucket",
            block_public_access=s3.BlockPublicAccess.BLOCK_ALL,
            encryption=s3.BucketEncryption.S3_MANAGED,
            enforce_ssl=False,  # allow CloudFront origin access; public access remains blocked
            removal_policy=RemovalPolicy.RETAIN,
        )

        if viewer_protocol_policy == "allow-all":
            policy = cloudfront.ViewerProtocolPolicy.ALLOW_ALL
        else:
            policy = cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS

        distribution = cloudfront.Distribution(
            self,
            "FrontendDistribution",
            default_root_object="index.html",
            default_behavior=cloudfront.BehaviorOptions(
                origin=origins.S3Origin(frontend_bucket),
                viewer_protocol_policy=policy,
                allowed_methods=cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
                cached_methods=cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
            ),
            error_responses=[
                cloudfront.ErrorResponse(
                    http_status=403,
                    response_http_status=200,
                    response_page_path="/index.html",
                ),
                cloudfront.ErrorResponse(
                    http_status=404,
                    response_http_status=200,
                    response_page_path="/index.html",
                ),
            ],
        )

        self.bucket = frontend_bucket
        self.distribution = distribution

        CfnOutput(self, "FrontendBucketName", value=frontend_bucket.bucket_name)
        CfnOutput(self, "FrontendDistributionId", value=distribution.distribution_id)
        CfnOutput(self, "FrontendDomainName", value=distribution.distribution_domain_name)
        CfnOutput(self, "FrontendUrl", value=f"https://{distribution.distribution_domain_name}")
        CfnOutput(self, "ApiUrlForConfigJs", value=api_url)
