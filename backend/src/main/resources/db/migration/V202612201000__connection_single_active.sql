CREATE UNIQUE INDEX uq_connection_single_active ON connection (active) WHERE active = 1;
