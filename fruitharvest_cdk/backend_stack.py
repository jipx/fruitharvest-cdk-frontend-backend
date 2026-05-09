from pathlib import Path

from aws_cdk import CfnOutput, Duration, Stack
from aws_cdk import aws_autoscaling as autoscaling
from aws_cdk import aws_certificatemanager as acm
from aws_cdk import aws_ec2 as ec2
from aws_cdk import aws_elasticloadbalancingv2 as elbv2
from aws_cdk import aws_iam as iam
from constructs import Construct


class BackendStack(Stack):
    def __init__(
        self,
        scope: Construct,
        construct_id: str,
        *,
        vpc: ec2.IVpc,
        image_bucket,
        products_table,
        inventory_table,
        idempotency_table,
        backend_repo_url: str,
        backend_repo_branch: str = "main",
        certificate_arn: str | None = None,
        api_domain_name: str | None = None,
        **kwargs,
    ) -> None:
        super().__init__(scope, construct_id, **kwargs)

        alb_sg = ec2.SecurityGroup(
            self,
            "AlbSecurityGroup",
            vpc=vpc,
            allow_all_outbound=True,
            description="Allow HTTP/HTTPS traffic from internet to public ALB",
        )
        alb_sg.add_ingress_rule(ec2.Peer.any_ipv4(), ec2.Port.tcp(80), "HTTP from internet")
        alb_sg.add_ingress_rule(ec2.Peer.any_ipv4(), ec2.Port.tcp(443), "HTTPS from internet")

        app_sg = ec2.SecurityGroup(
            self,
            "AppSecurityGroup",
            vpc=vpc,
            allow_all_outbound=True,
            description="Allow ALB to reach backend EC2 Nginx only",
        )
        app_sg.add_ingress_rule(alb_sg, ec2.Port.tcp(80), "HTTP from ALB only")

        role = iam.Role(
            self,
            "Ec2BackendRole",
            assumed_by=iam.ServicePrincipal("ec2.amazonaws.com"),
            managed_policies=[
                iam.ManagedPolicy.from_aws_managed_policy_name("AmazonSSMManagedInstanceCore"),
                iam.ManagedPolicy.from_aws_managed_policy_name("CloudWatchAgentServerPolicy"),
            ],
        )

        image_bucket.grant_read_write(role)
        products_table.grant_read_write_data(role)
        inventory_table.grant_read_write_data(role)
        idempotency_table.grant_read_write_data(role)

        user_data_path = Path(__file__).resolve().parent.parent / "user_data" / "ec2_userdata.sh"
        user_data_script = user_data_path.read_text(encoding="utf-8")
        user_data_script = (
            user_data_script
            .replace("__AWS_REGION__", Stack.of(self).region)
            .replace("__S3_BUCKET_NAME__", image_bucket.bucket_name)
            .replace("__PRODUCTS_TABLE__", products_table.table_name)
            .replace("__INVENTORY_TABLE__", inventory_table.table_name)
            .replace("__IDEMPOTENCY_TABLE__", idempotency_table.table_name)
            .replace("__BACKEND_REPO_URL__", backend_repo_url)
            .replace("__BACKEND_REPO_BRANCH__", backend_repo_branch)
        )

        launch_template = ec2.LaunchTemplate(
            self,
            "BackendLaunchTemplate",
            machine_image=ec2.MachineImage.latest_amazon_linux2023(),
            instance_type=ec2.InstanceType("t3.micro"),
            role=role,
            security_group=app_sg,
            user_data=ec2.UserData.custom(user_data_script),
            require_imdsv2=True,
        )

        asg = autoscaling.AutoScalingGroup(
            self,
            "BackendAsg",
            vpc=vpc,
            launch_template=launch_template,
            min_capacity=2,
            desired_capacity=2,
            max_capacity=4,
            vpc_subnets=ec2.SubnetSelection(subnet_type=ec2.SubnetType.PRIVATE_WITH_EGRESS),
            health_check=autoscaling.HealthCheck.elb(grace=Duration.minutes(5)),
        )

        asg.scale_on_cpu_utilization("CpuScaling", target_utilization_percent=65)

        alb = elbv2.ApplicationLoadBalancer(
            self,
            "BackendAlb",
            vpc=vpc,
            internet_facing=True,
            security_group=alb_sg,
            vpc_subnets=ec2.SubnetSelection(subnet_type=ec2.SubnetType.PUBLIC),
        )

        target_group = elbv2.ApplicationTargetGroup(
            self,
            "BackendTargetGroup",
            vpc=vpc,
            port=80,
            protocol=elbv2.ApplicationProtocol.HTTP,
            targets=[asg],
            health_check=elbv2.HealthCheck(
                path="/health",
                healthy_http_codes="200",
                interval=Duration.seconds(30),
                timeout=Duration.seconds(5),
                healthy_threshold_count=2,
                unhealthy_threshold_count=3,
            ),
        )

        if certificate_arn:
            certificate = acm.Certificate.from_certificate_arn(
                self,
                "ApiCertificate",
                certificate_arn,
            )

            alb.add_listener(
                "HttpsListener",
                port=443,
                open=False,
                certificates=[certificate],
                default_target_groups=[target_group],
            )

            alb.add_listener(
                "HttpListener",
                port=80,
                open=False,
                default_action=elbv2.ListenerAction.redirect(
                    protocol="HTTPS",
                    port="443",
                    permanent=True,
                ),
            )

            # Use apiDomainName when you have DNS pointing to ALB. Otherwise this output is the ALB DNS with https.
            self.api_url = f"https://{api_domain_name}" if api_domain_name else f"https://{alb.load_balancer_dns_name}"
        else:
            alb.add_listener(
                "HttpListener",
                port=80,
                open=False,
                default_target_groups=[target_group],
            )
            self.api_url = f"http://{alb.load_balancer_dns_name}"

        self.alb = alb
        self.alb_dns_name = alb.load_balancer_dns_name

        CfnOutput(self, "BackendAlbDnsName", value=alb.load_balancer_dns_name)
        CfnOutput(self, "BackendAlbUrl", value=self.api_url)
        CfnOutput(self, "AlbSecurityGroupId", value=alb_sg.security_group_id)
        CfnOutput(self, "AppSecurityGroupId", value=app_sg.security_group_id)
