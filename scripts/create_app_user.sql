CREATE ROLE app_user WITH LOGIN PASSWORD 'dev_password';
GRANT CONNECT ON DATABASE saas_analytics TO app_user;
