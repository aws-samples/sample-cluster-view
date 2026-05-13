import os

from aws_cdk import (
    aws_apigateway as apigateway,
    aws_logs as logs,
    aws_cognito as cognito,
    aws_amplify_alpha as amplify,
    aws_lambda as _lambda,
    RemovalPolicy,
    Stack,
    Annotations, Duration,
    CfnOutput,
)
from constructs import Construct
from .props import *
from cdk_nag import NagSuppressions


class WebAppPattern(Construct):
    __ARCH = _lambda.Architecture.ARM_64
    __ASSETS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')

    def __init__(self, scope: Construct, construct_id: str, props: WebAppPatternProps | InternalWebAppPatternProps) -> None:
        super().__init__(scope, construct_id)

        federate_idp = None
        self.app = self.__create_application(props)

        # Create security resources
        user_pool, user_pool_domain = self.__create_user_pool(props)
        self.user_pool_id = user_pool.user_pool_id
        cognito_domain = f"https://{user_pool_domain.domain_name}.auth.{Stack.of(self).region}.amazoncognito.com"
        cognito_authority = f'https://cognito-idp.{Stack.of(self).region}.amazonaws.com/{user_pool.user_pool_id}'

        # Create Federate Idp if needed
        if isinstance(props, InternalWebAppPatternProps):
            federate_idp = self._create_federate_idp(props, user_pool)
            CfnOutput(self, 'DomainIdpResponse', value=f'{cognito_domain}/oauth2/idpresponse')

        user_pool_client = self.__create_user_pool_client(props, user_pool, federate_idp)
        self.user_pool_client_id = user_pool_client.user_pool_client_id

        # Create networking resources
        self.api_authorizer = self.__create_authorizer(user_pool)
        self.api = self.__create_api(props, self.app.app_id)
        self.__create_api_key(props)
        api_invoke_url = f'https://{self.api.rest_api_id}.execute-api.{Stack.of(self).region}.amazonaws.com/dev'

        if props.deploy_test_endpoint:
            self.__create_test_integration(props, self.api, self.api_authorizer)

        # Define Amplify application environment variables
        self.app.add_environment(f'{props.framework_variable_prefix}_USER_POOL_CLIENT_ID', self.user_pool_client_id)
        self.app.add_environment(f'{props.framework_variable_prefix}_COGNITO_AUTHORITY', cognito_authority)
        self.app.add_environment(f'{props.framework_variable_prefix}_COGNITO_DOMAIN', cognito_domain)
        self.app.add_environment(f'{props.framework_variable_prefix}_API_URL', api_invoke_url)

        Annotations.of(self).add_warning(
            "Reminder: You must manually add the Amplify app domain to the list of Cognito App Client callback and sign-out URLs."
        )

        NagSuppressions.add_resource_suppressions(
            self.api,
            suppressions=[
                {
                    "id": "AwsSolutions-IAM4",
                    "reason": "Using AWS-managed policy for API Gateway CW logging in this environment.",
                }
            ],
            apply_to_children=True
        )

    # ------------------ FRONTEND ------------------ #
    def __create_application(self, props):
        app = amplify.App(
            self, 'AmplifyApp',
            source_code_provider=props.code_provider,
            app_name=props.app_name,
            environment_variables=props.env_vars
        )

        app.add_branch(
            'AmplifyAppBranch',
            auto_build=True,
            branch_name=props.branch_name,
            basic_auth=props.branch_auth
        )

        return app

    # ------------------ SECURITY ------------------ #
    def __create_user_pool(self, props):
        user_pool = cognito.UserPool(
            self, 'UserPool',
            feature_plan=cognito.FeaturePlan.PLUS,
            account_recovery=cognito.AccountRecovery.EMAIL_ONLY,
            removal_policy=RemovalPolicy.DESTROY,
            self_sign_up_enabled=False,
            sign_in_aliases=cognito.SignInAliases(username=False, email=True),
            user_pool_name=props.user_pool_name,
            advanced_security_mode=cognito.AdvancedSecurityMode.ENFORCED,
            password_policy=cognito.PasswordPolicy(
                min_length=8,
                require_uppercase=True,
                require_digits=True,
                require_symbols=True
            ),
        )

        domain = cognito.UserPoolDomain(
            self, 'UserPoolDomain',
            user_pool=user_pool,
            cognito_domain=cognito.CognitoDomainOptions(domain_prefix=props.user_pool_domain_prefix),
            managed_login_version=cognito.ManagedLoginVersion.NEWER_MANAGED_LOGIN
        )

        return user_pool, domain

    def __create_user_pool_client(self, props, user_pool, federate_idp):
        urls = [
            "http://localhost:3000",
            "https://localhost:3000",
        ]

        scopes = [cognito.OAuthScope.OPENID]

        # Full scopes for web login
        if federate_idp is None:
            scopes += [cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE]

        client_params = {
            'access_token_validity': Duration.days(1),
            'id_token_validity': Duration.days(1),
            'user_pool': user_pool,
            'user_pool_client_name': props.user_pool_client_name,
            'o_auth': cognito.OAuthSettings(
                flows=cognito.OAuthFlows(
                    authorization_code_grant=True
                ),
                scopes=scopes,
                callback_urls=urls,
                logout_urls=[f'{url}' for url in urls]
            )
        }

        # Configuration particular for Federate
        if federate_idp is not None:
            client_params.update({
                'supported_identity_providers': [
                    cognito.UserPoolClientIdentityProvider.custom(federate_idp.provider_name)
                ],
                'generate_secret': False,
            })

        client = cognito.UserPoolClient(
            self, 'UserPoolClient',
            **client_params
        )

        # Web login managed page
        if federate_idp is None:
            cognito.CfnManagedLoginBranding(
                self, 'LoginBranding',
                user_pool_id=user_pool.user_pool_id,
                client_id=client.user_pool_client_id,
                use_cognito_provided_values=True
            )

        return client

    def _create_federate_idp(self, props: InternalWebAppPatternProps, user_pool):
        return cognito.UserPoolIdentityProviderOidc(
            self,'FederateIdp',
            name='Federate',
            client_id=props.federate_service_profile_client_id,
            client_secret=props.federate_client_secret,
            issuer_url='https://idp.federate.amazon.com',
            scopes=['openid'],
            user_pool=user_pool,
            attribute_mapping=cognito.AttributeMapping(
                email=cognito.ProviderAttribute.other('EMAIL'),
                fullname=cognito.ProviderAttribute.other('DISPLAY_NAME'),
                given_name=cognito.ProviderAttribute.other('GIVEN_NAME'),
                nickname=cognito.ProviderAttribute.other('USER_NAME'),
            )
        )

    # ----------------- NETWORKING ----------------- #
    def __create_test_integration(self, props, api, authorizer):
        func = _lambda.Function(
            self, 'TestFunc',
            handler='index.handler',
            architecture=self.__ARCH,
            runtime=props.python_runtime,
            function_name=f'{api.rest_api_name}TestFunc',
            code=_lambda.Code.from_asset(f'{self.__ASSETS_PATH}/lambda/func_test'),
            log_group=logs.LogGroup(
                self, 'TestFuncLogGroup',
                removal_policy=RemovalPolicy.DESTROY,
            ),
        )

        resource = api.root.add_resource('test')
        resource.add_method(
            'GET',
            apigateway.LambdaIntegration(func),
            authorizer=authorizer,
            api_key_required=True
        )

        NagSuppressions.add_resource_suppressions(
            func.role,
            suppressions=[
                {
                    "id": "AwsSolutions-IAM4",
                    "reason": "This is a dummy function deployed to test the User pool authorizer.",
                }
            ],
        )

    def __create_authorizer(self, user_pool):
        return apigateway.CognitoUserPoolsAuthorizer(
            self, 'CognitoAuthorizer',
            authorizer_name='CognitoAuthorizer',
            cognito_user_pools=[user_pool]
        )

    def __create_api_key(self, props):
        # Usage plan
        plan = apigateway.CfnUsagePlan(
            self, "UsagePlan",
            throttle=props.api_key_throttle
        )

        plan.api_stages = [
            apigateway.CfnUsagePlan.ApiStageProperty(
                api_id=self.api.rest_api_id,
                stage=self.api.deployment_stage.stage_name
            )
        ]

        # Create an API Key
        cfn_key = apigateway.CfnApiKey(
            self, "ApiKey",
            enabled=True,
            name=props.api_key_name
        )

        # Attach key to usage plan
        apigateway.CfnUsagePlanKey(
            self, "PlanKey",
            key_id=cfn_key.ref,
            key_type="API_KEY",
            usage_plan_id=plan.ref
        )

    def __create_api(self, props, app_id):
        props.api_allowed_origins.extend([
            f'https://{props.branch_name}.{app_id}.amplifyapp.com'
        ])

        access_logs = logs.LogGroup(
            self, "ApiAccessLogs",
            retention=logs.RetentionDays.ONE_MONTH,
            removal_policy=RemovalPolicy.DESTROY,
        )

        api = apigateway.RestApi(
            self, 'RestApi',
            rest_api_name=props.api_name,
            default_cors_preflight_options=apigateway.CorsOptions(
                allow_origins=apigateway.Cors.ALL_ORIGINS,
                allow_methods=apigateway.Cors.ALL_METHODS,
                allow_headers=props.api_allowed_headers,
                allow_credentials=True,
            ),
            deploy=True,
            retain_deployments=False,
            deploy_options=apigateway.StageOptions(
                stage_name='dev',
                variables={
                    'env': 'dev'
                },
                logging_level=apigateway.MethodLoggingLevel.ERROR,
                access_log_destination=apigateway.LogGroupLogDestination(access_logs),
            ),
            cloud_watch_role=True,
            binary_media_types=props.api_binary_media_types,
        )

        apigateway.RequestValidator(
            self, "BasicRequestValidator",
            rest_api=api,
            validate_request_body=True,
            validate_request_parameters=True
        )

        return api
