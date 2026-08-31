# DRIFT

**DRIFT** is a portfolio analytics and trading simulation platform designed to help users analyse financial portfolios and experiment with trading strategies.

This repository contains the backend services for DRIFT, including a unified **FastAPI API** designed for AWS Lambda and the Terraform infrastructure used to deploy the application to AWS.

## Tech Stack

* Python / FastAPI
* PostgreSQL
* AWS Lambda
* AWS API Gateway
* Terraform
* Docker

## Getting Started

```bash
make setup
```

Run the backend:

```bash
make backend-run-unified
```

Run tests:

```bash
make test
```

## Deployment

DRIFT uses three environments:

* **dev** : development and testing
* **staging** : release validation
* **production** : live environment

Infrastructure is managed with Terraform and deployments are handled through GitHub Actions. 

## Project Structure

```text
services/                 # Backend services
infrastructure/terraform/ # AWS infrastructure
drift-frontend/            # Frontend
```

