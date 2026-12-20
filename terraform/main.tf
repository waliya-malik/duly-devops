# Terraform creates our whole cloud setup on AWS:
#   1. a VPC with a public subnet and internet gateway (network.tf),
#   2. an SSH key pair (so we and the GitHub Actions pipeline can log in),
#   3. a security group (the firewall: which ports are open),
#   4. the EC2 virtual machine itself, running Ubuntu 24.04,
#   5. an Elastic IP: a fixed public address that survives stop/start.

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region
}

# Find the newest official Ubuntu 24.04 image (Canonical's AWS account is 099720109477)
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

# Upload our public SSH key so we (and the GitHub Actions pipeline) can log in
resource "aws_key_pair" "deployer" {
  key_name   = "duly-key"
  public_key = file(pathexpand(var.public_key_path))
}

# The firewall
resource "aws_security_group" "duly" {
  name        = "duly-sg"
  description = "Duly: SSH, web and Grafana"
  vpc_id      = aws_vpc.duly.id

  ingress {
    description = "SSH (key login only). Open to all because GitHub Actions runners use changing IPs"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_cidr]
  }
  ingress {
    description = "The website"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    description = "Grafana dashboard"
    from_port   = 30300
    to_port     = 30300
    protocol    = "tcp"
    cidr_blocks = [var.grafana_cidr]
  }
  egress {
    description = "Allow the server to reach the internet (updates, images)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# The server
resource "aws_instance" "duly" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.deployer.key_name
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.duly.id]

  root_block_device {
    volume_size = 20 # GB; the free tier includes up to 30 GB
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_tokens = "required" # safer instance metadata (IMDSv2)
  }

  tags = {
    Name    = "duly-server"
    Project = "devops-lab"
  }
}

# A fixed public IP address: it stays the same when the server is stopped and started again,
# so the EC2_HOST setting in GitHub never has to change.
resource "aws_eip" "duly" {
  domain     = "vpc"
  instance   = aws_instance.duly.id
  depends_on = [aws_internet_gateway.duly]
  tags = {
    Name    = "duly-ip"
    Project = "devops-lab"
  }
}
