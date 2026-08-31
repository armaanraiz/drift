from backend.db.migrate import run_migrations


def handler(event, context):
    applied = run_migrations()
    return {
        "statusCode": 200,
        "body": {
            "status": "ok",
            "applied_migrations": applied,
        },
    }
