from typing import Literal
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from .database import get_db
from .models import Project, ProjectDocument, User
from .security import current_user

router = APIRouter(prefix="/api/projects")
MAX_DOCUMENT = 10 * 1024 * 1024

def project_access(project_id: str, user=Depends(current_user), db: Session=Depends(get_db)):
    project = db.scalar(select(Project).where(Project.id == project_id, Project.workspace_id == user.workspace_id))
    if not project:
        raise HTTPException(404, "Project not found.")
    return project

@router.put("/{project_id}/category")
def category(category: Literal["internal", "public"], project=Depends(project_access), db: Session=Depends(get_db)):
    project.category = category
    db.commit()
    return {"category": category}

@router.get("/{project_id}/documents")
def documents(project=Depends(project_access), db: Session=Depends(get_db)):
    d = ProjectDocument
    rows = db.execute(select(d.id, d.name, d.created_at, User.name.label("uploader"))
                      .join(User, d.uploader_id == User.id).where(d.project_id == project.id)
                      .order_by(d.created_at.desc()))
    return [dict(row._mapping) for row in rows]

@router.post("/{project_id}/documents", status_code=201)
async def upload(name: str, request: Request, user=Depends(current_user), project=Depends(project_access), db: Session=Depends(get_db)):
    if not name.strip() or len(name) > 240 or any(ord(c) < 32 or c in "/\\" for c in name):
        raise HTTPException(400, "Invalid filename.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_DOCUMENT:
            raise HTTPException(413, "Documents must be 10 MB or smaller.")
        data.extend(chunk)
    doc = ProjectDocument(project_id=project.id, uploader_id=user.id, name=name, content=bytes(data))
    db.add(doc)
    db.commit()
    return {"id": doc.id}

@router.get("/{project_id}/documents/{doc_id}")
def download(doc_id: str, project=Depends(project_access), db: Session=Depends(get_db)):
    doc = db.scalar(select(ProjectDocument).where(ProjectDocument.id == doc_id, ProjectDocument.project_id == project.id))
    if not doc:
        raise HTTPException(404, "Document not found.")
    return Response(doc.content, media_type="application/octet-stream",
                    headers={"Content-Disposition": "attachment; filename*=UTF-8''" + quote(doc.name, safe="")})
