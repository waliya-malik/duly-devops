# Settings you can change. Put your own values in terraform.tfvars (that file is git-ignored).

variable "region" {
  description = "AWS region to create the server in"
  type        = string
  default     = "us-east-1"
}

variable "instance_type" {
  description = "Server size. Pick one marked 'Free tier eligible' in your EC2 console (see docs/04-aws-server.md)"
  type        = string
  default     = "t3.small"
}

variable "public_key_path" {
  description = "Your public SSH key"
  type        = string
  default     = "~/.ssh/duly.pub"
}

variable "ssh_cidr" {
  description = "Who may connect over SSH. 0.0.0.0/0 is needed for GitLab's shared runners; login still needs the private key"
  type        = string
  default     = "0.0.0.0/0"
}

variable "grafana_cidr" {
  description = "Who may open Grafana. Set to your own IP, e.g. 203.0.113.7/32, to keep it private"
  type        = string
  default     = "0.0.0.0/0"
}
