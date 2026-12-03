terraform {
  # S3 backend のネイティブロック（use_lockfile）が使える 1.10 以降
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.82, < 7.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = ">= 2.4, < 3.0"
    }
  }

  # state は S3 に置く。バケット名などは backend.hcl で渡す（README 参照）
  # バケット自体は infra/bootstrap で作成する
  backend "s3" {}
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Project     = var.project
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}
