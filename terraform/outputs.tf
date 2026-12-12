# Printed after "terraform apply" finishes

output "public_ip" {
  description = "The server's public IP address"
  value       = aws_instance.duly.public_ip
}

output "website" {
  value = "http://${aws_instance.duly.public_ip}"
}

output "grafana" {
  value = "http://${aws_instance.duly.public_ip}:30300"
}

output "ssh" {
  value = "ssh -i ~/.ssh/duly ubuntu@${aws_instance.duly.public_ip}"
}
