from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from lib.db import db
from models.governance import Guidance, GuidanceIn

router = APIRouter()


@router.get("/guidance", response_model=list[Guidance])
async def list_guidance():
    docs = await db.guidance.find({}, {"_id": 0}).sort("code", 1).to_list(500)
    return [Guidance(**d) for d in docs]


@router.post("/guidance", response_model=Guidance)
async def create_guidance(body: GuidanceIn):
    if await db.guidance.find_one({"code": body.code}):
        raise HTTPException(status_code=409, detail=f"Guidance code {body.code} already exists")
    item = Guidance(**body.model_dump())
    await db.guidance.insert_one(item.model_dump())
    return item


@router.put("/guidance/{id}", response_model=Guidance)
async def update_guidance(id: str, body: GuidanceIn):
    doc = await db.guidance.find_one({"id": id})
    if not doc:
        raise HTTPException(status_code=404, detail="Guidance not found")
    clash = await db.guidance.find_one({"code": body.code, "id": {"$ne": id}})
    if clash:
        raise HTTPException(status_code=409, detail=f"Guidance code {body.code} already exists")
    update = {**body.model_dump(), "version": doc.get("version", 1) + 1, "updated_at": datetime.now(timezone.utc)}
    await db.guidance.update_one({"id": id}, {"$set": update})
    doc.update(update)
    doc.pop("_id", None)
    return Guidance(**doc)


@router.delete("/guidance/{id}")
async def delete_guidance(id: str):
    res = await db.guidance.delete_one({"id": id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Guidance not found")
    return {"ok": True}
