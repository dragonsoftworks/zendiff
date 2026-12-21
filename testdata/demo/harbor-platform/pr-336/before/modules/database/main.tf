resource "aws_db_instance" "primary" {
  identifier           = "harbor-primary"
  engine               = "postgres"
  engine_version       = "16.4"
  instance_class       = "db.r6g.xlarge"
  allocated_storage    = 200
  multi_az             = true
  storage_encrypted    = true
  deletion_protection  = true
  backup_retention_period = 14
}
