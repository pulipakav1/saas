

set -euo pipefail

REGION="us-east-1"
ALB_NAME="saas-analytics-alb"
CLUSTER="saas-analytics-cluster"
SERVICE="saas-analytics-service"
SNS_TOPIC="arn:aws:sns:${REGION}:ACCOUNT_ID:saas-analytics-alerts"

echo "Creating CloudWatch alarms for 99.9% SLA..."

aws cloudwatch put-metric-alarm \
  --alarm-name "saas-5xx-rate-high" \
  --alarm-description "5xx error rate exceeds 0.1% (SLA breach)" \
  --metric-name "HTTPCode_Target_5XX_Count" \
  --namespace "AWS/ApplicationELB" \
  --dimensions Name=LoadBalancer,Value="${ALB_NAME}" \
  --statistic Sum \
  --period 60 \
  --evaluation-periods 3 \
  --threshold 5 \
  --comparison-operator GreaterThanThreshold \
  --treat-missing-data notBreaching \
  --alarm-actions "${SNS_TOPIC}" \
  --region "${REGION}"

aws cloudwatch put-metric-alarm \
  --alarm-name "saas-p95-latency-high" \
  --alarm-description "p95 response time exceeds 200ms" \
  --metric-name "TargetResponseTime" \
  --namespace "AWS/ApplicationELB" \
  --dimensions Name=LoadBalancer,Value="${ALB_NAME}" \
  --extended-statistic "p95" \
  --period 60 \
  --evaluation-periods 5 \
  --threshold 0.2 \
  --comparison-operator GreaterThanThreshold \
  --alarm-actions "${SNS_TOPIC}" \
  --region "${REGION}"

aws cloudwatch put-metric-alarm \
  --alarm-name "saas-ecs-cpu-high" \
  --alarm-description "ECS CPU utilization exceeds 80%" \
  --metric-name "CPUUtilization" \
  --namespace "AWS/ECS" \
  --dimensions \
    Name=ClusterName,Value="${CLUSTER}" \
    Name=ServiceName,Value="${SERVICE}" \
  --statistic Average \
  --period 60 \
  --evaluation-periods 3 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --alarm-actions "${SNS_TOPIC}" \
  --region "${REGION}"

aws cloudwatch put-metric-alarm \
  --alarm-name "saas-ecs-memory-high" \
  --alarm-description "ECS memory utilization exceeds 85%" \
  --metric-name "MemoryUtilization" \
  --namespace "AWS/ECS" \
  --dimensions \
    Name=ClusterName,Value="${CLUSTER}" \
    Name=ServiceName,Value="${SERVICE}" \
  --statistic Average \
  --period 60 \
  --evaluation-periods 3 \
  --threshold 85 \
  --comparison-operator GreaterThanThreshold \
  --alarm-actions "${SNS_TOPIC}" \
  --region "${REGION}"

aws cloudwatch put-metric-alarm \
  --alarm-name "saas-rds-cpu-high" \
  --alarm-description "RDS CPU utilization exceeds 70%" \
  --metric-name "CPUUtilization" \
  --namespace "AWS/RDS" \
  --dimensions Name=DBInstanceIdentifier,Value="saas-analytics-db" \
  --statistic Average \
  --period 60 \
  --evaluation-periods 3 \
  --threshold 70 \
  --comparison-operator GreaterThanThreshold \
  --alarm-actions "${SNS_TOPIC}" \
  --region "${REGION}"

aws application-autoscaling register-scalable-target \
  --service-namespace ecs \
  --scalable-dimension ecs:service:DesiredCount \
  --resource-id "service/${CLUSTER}/${SERVICE}" \
  --min-capacity 2 \
  --max-capacity 20 \
  --region "${REGION}"

aws application-autoscaling put-scaling-policy \
  --policy-name "saas-scale-out" \
  --service-namespace ecs \
  --scalable-dimension ecs:service:DesiredCount \
  --resource-id "service/${CLUSTER}/${SERVICE}" \
  --policy-type TargetTrackingScaling \
  --target-tracking-scaling-policy-configuration '{
    "TargetValue": 60.0,
    "PredefinedMetricSpecification": {
      "PredefinedMetricType": "ECSServiceAverageCPUUtilization"
    },
    "ScaleOutCooldown": 60,
    "ScaleInCooldown": 300
  }' \
  --region "${REGION}"

echo "All CloudWatch alarms and autoscaling policies created."
