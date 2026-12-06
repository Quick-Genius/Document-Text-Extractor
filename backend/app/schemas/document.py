from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class DocumentBase(BaseModel):
    filename: str
    originalName: str
    fileType: str
    fileSize: int
    filePath: str
    status: str

class DocumentCreate(DocumentBase):
    pass

class Job(BaseModel):
    id: str
    status: str
    retryCount: Optional[int] = 0
    maxRetries: Optional[int] = 3
    startedAt: Optional[datetime] = None
    completedAt: Optional[datetime] = None
    failedAt: Optional[datetime] = None
    errorMessage: Optional[str] = None
    createdAt: Optional[datetime] = None
    updatedAt: Optional[datetime] = None
    class Config:
        from_attributes = True

class ProcessedData(BaseModel):
    id: str
    extractedText: Optional[str] = None
    title: Optional[str] = None
    category: Optional[str] = None
    summary: Optional[str] = None
    keywords: Optional[List[str]] = None
    metadata: Optional[dict] = None
    confidenceScore: Optional[float] = None
    isReviewed: bool = False
    isFinalized: bool = False
    class Config:
        from_attributes = True

class DocumentResponse(DocumentBase):
    id: str
    userId: str
    uploadedAt: datetime
    updatedAt: Optional[datetime] = None
    job: Optional[Job] = None
    processedData: Optional[ProcessedData] = None
    queuePosition: Optional[int] = None

    class Config:
        from_attributes = True

class PaginationResponse(BaseModel):
    total: int
    page: int
    limit: int
    pages: int

class DocumentListResponse(BaseModel):
    documents: List[DocumentResponse]
    pagination: Optional[PaginationResponse] = None

class DocumentFilters(BaseModel):
    status: Optional[str] = None
    search: Optional[str] = None
    sort_by: str = "uploadedAt"
    order: str = "desc"
    page: int = 1
    limit: int = 20
