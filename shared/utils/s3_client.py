import boto3

s3 = boto3.client("s3")


def upload_json(bucket: str, key: str, data: dict):
    import json

    s3.put_object(Bucket=bucket, Key=key, Body=json.dumps(data))
