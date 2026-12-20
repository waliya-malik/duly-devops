# Our own private network on AWS (instead of the account's default VPC):
#   VPC (10.0.0.0/16) -> one public subnet -> internet gateway -> route to the internet

data "aws_availability_zones" "available" {
  state = "available"
}

resource "aws_vpc" "duly" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "duly-vpc", Project = "devops-lab" }
}

# The door between our VPC and the internet
resource "aws_internet_gateway" "duly" {
  vpc_id = aws_vpc.duly.id
  tags   = { Name = "duly-igw", Project = "devops-lab" }
}

# Servers here get no automatic public IP; the server gets a fixed Elastic IP instead (main.tf)
resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.duly.id
  cidr_block              = "10.0.1.0/24"
  availability_zone       = data.aws_availability_zones.available.names[0]
  map_public_ip_on_launch = false
  tags                    = { Name = "duly-public-subnet", Project = "devops-lab" }
}

# Send all internet traffic through the internet gateway
resource "aws_route_table" "public" {
  vpc_id = aws_vpc.duly.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.duly.id
  }
  tags = { Name = "duly-public-rt", Project = "devops-lab" }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}
