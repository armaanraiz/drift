PYTHON=python3
PIP=pip3

FRONTEND_DIR=frontend
DRIFT_FRONTEND_DIR=drift-frontend
DRIFT_FRONTEND_BUILD_DIR=$(DRIFT_FRONTEND_DIR)/out
SERVICES_DIR=services
TERRAFORM_DIR=infrastructure/terraform
NETWORK_TERRAFORM_DIR=$(TERRAFORM_DIR)/network

BASE_PORT=8001
BASE_URL ?= $(TESTING_SERVICE_BASE_URL)
PROJECT_NAME ?= drift
ENVIRONMENT ?= dev
API_STAGE_NAME ?= $(if $(filter production,$(ENVIRONMENT)),prod,$(ENVIRONMENT))
AWS_REGION ?= ap-southeast-2
AWS_ACCOUNT_ID ?= $(shell aws sts get-caller-identity --query Account --output text 2>/dev/null)
ECR_REPOSITORY_NAME ?= $(PROJECT_NAME)-backend
API_LAMBDA_NAME ?= $(PROJECT_NAME)-$(ENVIRONMENT)-api
MIGRATION_LAMBDA_NAME ?= $(PROJECT_NAME)-$(ENVIRONMENT)-db-migrate
LAMBDA_PLATFORM ?= linux/amd64
IMAGE_TAG ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo latest)
ECR_REPOSITORY_URL ?= $(shell aws ecr describe-repositories --region $(AWS_REGION) --repository-names $(ECR_REPOSITORY_NAME) --query 'repositories[0].repositoryUri' --output text 2>/dev/null)
IMAGE_URI ?= $(ECR_REPOSITORY_URL):$(IMAGE_TAG)
TF_VARS_FILE ?= environments/$(ENVIRONMENT).tfvars
TERRAFORM_ENV_ARGS = -var-file="$(TF_VARS_FILE)" -var="environment=$(ENVIRONMENT)" -var="api_stage_name=$(API_STAGE_NAME)"

# Shared network Terraform backend (always key drift/network/terraform.tfstate).
# CI sets TF_CLI_ARGS_init for the *app* backend; Terraform merges that into every init/apply unless unset.
NETWORK_STATE_KEY = drift/network/terraform.tfstate
NETWORK_TF = env -u TF_CLI_ARGS_init -u TF_CLI_ARGS
APP_STATE_KEY = drift/$(ENVIRONMENT)/terraform.tfstate
APP_TF = env -u TF_CLI_ARGS_init -u TF_CLI_ARGS
FRONTEND_BUCKET ?= $(shell terraform -chdir=$(TERRAFORM_DIR) output -raw frontend_bucket_name 2>/dev/null)
FRONTEND_CLOUDFRONT_DISTRIBUTION_ID ?= $(shell terraform -chdir=$(TERRAFORM_DIR) output -raw frontend_cloudfront_distribution_id 2>/dev/null)

# discover services automatically
SERVICES := $(notdir $(wildcard $(SERVICES_DIR)/*))

# Backend

backend-install:
	$(PIP) install \
		fastapi \
		uvicorn[standard] \
		pydantic \
		boto3 \
		pandas \
		numpy \
		scikit-learn \
		yfinance \
		requests \
		python-dotenv \
		httpx \
		pytest \
		pytest-cov \
		ruff \
		black \
		mypy
	$(PIP) freeze > requirements.txt


backend-dev:
	$(PIP) install -r requirements.txt


# run all backend services automatically
backend-run:
	@echo "Starting services..."
	@i=0; \
	for svc in $(SERVICES); do \
		port=$$(( $(BASE_PORT) + $$i )); \
		echo "Starting $$svc on port $$port"; \
		uvicorn services.$$svc.app.main:app --reload --port $$port & \
		i=$$(( $$i + 1 )); \
	done; \
	wait

backend-run-unified:
	uvicorn backend.main:app --reload --port $(BASE_PORT)


backend-test:
	python3 -m pytest services/ tests/


testing-service-local:
	python3 -m services.testing_service.app.runner --mode local --report-path artifacts/testing-service-local-report.md --pdf-report-path artifacts/testing-service-local-report.pdf --json-report-path artifacts/testing-service-local-run.json


testing-service-smoke:
	test -n "$(BASE_URL)"
	python3 -m services.testing_service.app.runner --mode smoke --base-url "$(BASE_URL)" --report-path artifacts/testing-service-smoke-report.md --pdf-report-path artifacts/testing-service-smoke-report.pdf --json-report-path artifacts/testing-service-smoke-run.json


backend-lint:
	ruff check .
	black --check --quiet .
	mypy .


backend-format:
	black .


# Frontend

frontend-install:
	cd $(FRONTEND_DIR) && npm install
	cd $(FRONTEND_DIR) && npm install \
		axios \
		react-router-dom \
		recharts \
		d3 \
		@tanstack/react-query \
		zustand


frontend-dev:
	cd $(FRONTEND_DIR) && npm run dev


frontend-build:
	cd $(FRONTEND_DIR) && npm run build

drift-frontend-install:
	cd $(DRIFT_FRONTEND_DIR) && npm ci

drift-frontend-build:
	cd $(DRIFT_FRONTEND_DIR) && npm run build

drift-frontend-deploy: drift-frontend-build
	test -n "$(FRONTEND_BUCKET)"
	test -n "$(FRONTEND_CLOUDFRONT_DISTRIBUTION_ID)"
	aws s3 sync "$(DRIFT_FRONTEND_BUILD_DIR)/" "s3://$(FRONTEND_BUCKET)/" --delete
	aws cloudfront create-invalidation --distribution-id "$(FRONTEND_CLOUDFRONT_DISTRIBUTION_ID)" --paths "/*"


# Full project setup

setup: backend-install frontend-install


# Run full dev environment

dev:
	make backend-run & make frontend-dev


test:
	make backend-test


lint:
	make backend-lint


format:
	make backend-format


stop:
	pkill -f uvicorn || true


# AWS deployment

terraform-init:
	@$(MAKE) terraform-init-app-only

terraform-init-network:
	@$(MAKE) terraform-init-network-only

terraform-init-network-only:
	@if [ -z "$$TF_VAR_terraform_state_bucket" ] && [ -z "$$TF_STATE_BUCKET" ]; then \
		echo "Set TF_VAR_terraform_state_bucket or TF_STATE_BUCKET for network Terraform."; exit 1; \
	fi
	@if [ -z "$$TF_LOCK_TABLE" ]; then \
		echo "Set TF_LOCK_TABLE (DynamoDB lock table name) for network Terraform init."; exit 1; \
	fi
	@BUCKET="$$TF_VAR_terraform_state_bucket"; [ -n "$$BUCKET" ] || BUCKET="$$TF_STATE_BUCKET"; \
	cd $(NETWORK_TERRAFORM_DIR) && $(NETWORK_TF) terraform init -reconfigure \
		-backend-config="bucket=$$BUCKET" \
		-backend-config="key=$(NETWORK_STATE_KEY)" \
		-backend-config="region=$(AWS_REGION)" \
		-backend-config="dynamodb_table=$$TF_LOCK_TABLE" \
		-backend-config=encrypt=true

terraform-apply-network: terraform-init-network-only
	cd $(NETWORK_TERRAFORM_DIR) && $(NETWORK_TF) terraform apply -auto-approve

terraform-bootstrap-ecr: terraform-init-network-only
	cd $(NETWORK_TERRAFORM_DIR) && $(NETWORK_TF) sh -c '\
		if ! terraform state show aws_ecr_repository.backend >/dev/null 2>&1 && \
		   aws ecr describe-repositories --region $(AWS_REGION) --repository-names $(ECR_REPOSITORY_NAME) >/dev/null 2>&1; then \
			terraform import aws_ecr_repository.backend $(ECR_REPOSITORY_NAME); \
		fi'
	cd $(NETWORK_TERRAFORM_DIR) && $(NETWORK_TF) terraform apply -target=aws_ecr_repository.backend -auto-approve

docker-build:
	test -n "$(ECR_REPOSITORY_URL)"
	docker buildx build --platform $(LAMBDA_PLATFORM) --provenance=false --load -t $(IMAGE_URI) .

docker-login:
	aws ecr get-login-password --region $(AWS_REGION) | docker login --username AWS --password-stdin $(AWS_ACCOUNT_ID).dkr.ecr.$(AWS_REGION).amazonaws.com

docker-push: docker-login
	test -n "$(ECR_REPOSITORY_URL)"
	docker buildx build --platform $(LAMBDA_PLATFORM) --provenance=false --push -t $(IMAGE_URI) .

terraform-plan:
	@$(MAKE) terraform-init-app-only
	cd $(TERRAFORM_DIR) && $(APP_TF) terraform plan $(TERRAFORM_ENV_ARGS) -var="lambda_image_uri=$(IMAGE_URI)"

terraform-apply:
	@$(MAKE) terraform-init-app-only
	cd $(TERRAFORM_DIR) && $(APP_TF) terraform apply $(TERRAFORM_ENV_ARGS) -var="lambda_image_uri=$(IMAGE_URI)"

terraform-destroy:
	@$(MAKE) terraform-init-app-only
	cd $(TERRAFORM_DIR) && $(APP_TF) terraform destroy $(TERRAFORM_ENV_ARGS) -var="lambda_image_uri=$(IMAGE_URI)"

terraform-init-app-only:
	@if [ -z "$$TF_VAR_terraform_state_bucket" ] && [ -z "$$TF_STATE_BUCKET" ]; then \
		echo "Set TF_VAR_terraform_state_bucket or TF_STATE_BUCKET for app Terraform."; exit 1; \
	fi
	@if [ -z "$$TF_LOCK_TABLE" ]; then \
		echo "Set TF_LOCK_TABLE (DynamoDB lock table name) for app Terraform init."; exit 1; \
	fi
	@BUCKET="$$TF_VAR_terraform_state_bucket"; [ -n "$$BUCKET" ] || BUCKET="$$TF_STATE_BUCKET"; \
	cd $(TERRAFORM_DIR) && $(APP_TF) terraform init -reconfigure \
		-backend-config="bucket=$$BUCKET" \
		-backend-config="key=$(APP_STATE_KEY)" \
		-backend-config="region=$(AWS_REGION)" \
		-backend-config="dynamodb_table=$$TF_LOCK_TABLE" \
		-backend-config=encrypt=true

db-migrate:
	aws lambda invoke --region $(AWS_REGION) --function-name $(MIGRATION_LAMBDA_NAME) --cli-binary-format raw-in-base64-out --payload '{}' migration-response.json

deploy-aws: terraform-bootstrap-ecr docker-push terraform-apply db-migrate

deploy-dev:
	$(MAKE) deploy-aws ENVIRONMENT=dev API_STAGE_NAME=dev

deploy-staging:
	$(MAKE) deploy-aws ENVIRONMENT=staging API_STAGE_NAME=staging

deploy-production:
	@if [ -z "$$TF_VAR_auth_secret_key" ]; then \
		echo "Set TF_VAR_auth_secret_key before production deploy."; exit 1; \
	fi
	@if [ -z "$$TF_VAR_cost_alert_email" ]; then \
		echo "Set TF_VAR_cost_alert_email before production deploy (cost guardrails are enabled)."; exit 1; \
	fi
	$(MAKE) deploy-aws ENVIRONMENT=production API_STAGE_NAME=prod

ephemeral-up:
	@if [ "$(ENVIRONMENT)" = "production" ]; then \
		echo "ephemeral-up is only for dev/staging."; exit 1; \
	fi
	$(MAKE) deploy-aws ENVIRONMENT=$(ENVIRONMENT) API_STAGE_NAME=$(API_STAGE_NAME)

ephemeral-down:
	@if [ "$(ENVIRONMENT)" = "production" ]; then \
		echo "Refusing to destroy production with ephemeral-down."; exit 1; \
	fi
	$(MAKE) terraform-destroy ENVIRONMENT=$(ENVIRONMENT) API_STAGE_NAME=$(API_STAGE_NAME)

ephemeral-up-dev:
	$(MAKE) ephemeral-up ENVIRONMENT=dev API_STAGE_NAME=dev

ephemeral-down-dev:
	$(MAKE) ephemeral-down ENVIRONMENT=dev API_STAGE_NAME=dev

ephemeral-up-staging:
	$(MAKE) ephemeral-up ENVIRONMENT=staging API_STAGE_NAME=staging

ephemeral-down-staging:
	$(MAKE) ephemeral-down ENVIRONMENT=staging API_STAGE_NAME=staging