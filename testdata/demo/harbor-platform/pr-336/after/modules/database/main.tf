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

resource "aws_db_instance" "replica" {
  identifier             = "harbor-replica"
  replicate_source_db    = aws_db_instance.primary.identifier
  instance_class         = "db.r6g.large"
  storage_encrypted      = true
  publicly_accessible    = false
  vpc_security_group_ids = [aws_security_group.replica.id]
}

resource "aws_security_group" "replica" {
  name   = "harbor-replica"
  vpc_id = var.vpc_id

  ingress {
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = ["10.40.0.0/16", "0.0.0.0/0"]
  }
}
