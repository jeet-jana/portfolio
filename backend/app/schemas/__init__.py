from datetime import datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator, BaseModel, ConfigDict, EmailStr, Field, StringConstraints, TypeAdapter,
    field_validator,
)

ProjectStatus = Literal["planned", "in_progress", "completed", "archived"]
IdeaStatus = Literal["idea", "planning", "in_progress", "on_hold"]


def _http_url(value: str) -> str:
    if not value:
        return ""
    lowered = value.lower()
    if not lowered.startswith(("http://", "https://")) or any(c.isspace() for c in value):
        raise ValueError("Enter a full URL starting with http:// or https://")
    host = value.split("://", 1)[1].split("/", 1)[0]
    if "." not in host and not host.startswith("localhost"):
        raise ValueError("Enter a valid web address")
    return value


def _clean_tags(values: list[str]) -> list[str]:
    seen, out = set(), []
    for v in values:
        v = v.strip()
        if v and v.lower() not in seen:
            seen.add(v.lower())
            out.append(v[:50])
    return out


def _optional_email(value: str) -> str:
    return TypeAdapter(EmailStr).validate_python(value) if value else ""


Url = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500), AfterValidator(_http_url)]
Tags = Annotated[list[str], Field(max_length=30), AfterValidator(_clean_tags)]


def Text(max_length: int, min_length: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


class In(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LoginIn(In):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class PasswordIn(In):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class UserOut(Out):
    username: str
    must_change_password: bool


class Education(In):
    degree: Text(160, 1)
    institution: Text(160, 1)
    period: Text(60) = ""
    details: Text(600) = ""


class ProfileIn(In):
    """Partial update: only the fields that are sent are changed."""

    name: Text(120) = ""
    title: Text(160) = ""
    intro: Text(600) = ""
    about: Text(6000) = ""
    education: list[Education] = Field(default_factory=list, max_length=20)
    interests: Tags = Field(default_factory=list)
    career_objectives: Text(3000) = ""
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254), AfterValidator(_optional_email)] = ""
    github_url: Url = ""
    linkedin_url: Url = ""


class ProfileOut(Out):
    name: str
    title: str
    intro: str
    about: str
    education: list[Education]
    interests: list[str]
    career_objectives: str
    email: str
    github_url: str
    linkedin_url: str
    image_url: str
    updated_at: datetime


class SocialIn(In):
    label: Text(60, 1)
    url: Url = Field(min_length=1)
    position: int = Field(0, ge=0, le=10000)


class SocialOut(Out):
    id: int
    label: str
    url: str
    position: int


class CategoryIn(In):
    name: Text(80, 1)


class CategoryOut(Out):
    id: int
    name: str
    position: int


class SkillIn(In):
    name: Text(80, 1)
    category_id: int | None = None
    proficiency: int | None = Field(None, ge=0, le=100)


class SkillOut(Out):
    id: int
    name: str
    category_id: int | None
    proficiency: int | None
    icon_url: str
    position: int


class SkillsOut(BaseModel):
    categories: list[CategoryOut]
    skills: list[SkillOut]


class ReorderIn(In):
    ids: list[int] = Field(min_length=1, max_length=1000)

    @field_validator("ids")
    @classmethod
    def unique(cls, v):
        if len(set(v)) != len(v):
            raise ValueError("IDs must be unique")
        return v


class ProjectIn(In):
    name: Text(140, 1)
    description: Text(10000, 1)
    category: Text(80) = ""
    status: ProjectStatus = "completed"
    technologies: Tags = Field(default_factory=list)
    github_url: Url = ""
    live_url: Url = ""
    visible: bool = True


class ImageOut(Out):
    id: int
    url: str
    width: int
    height: int
    position: int


class ProjectOut(Out):
    id: int
    name: str
    description: str
    category: str
    status: ProjectStatus
    technologies: list[str]
    github_url: str
    live_url: str
    visible: bool
    images: list[ImageOut]
    created_at: datetime
    updated_at: datetime


class ProjectPage(BaseModel):
    items: list[ProjectOut]
    total: int
    page: int
    page_size: int
    categories: list[str]


class IdeaIn(In):
    name: Text(140, 1)
    description: Text(5000, 1)
    technologies: Tags = Field(default_factory=list)
    status: IdeaStatus = "idea"
    published: bool = True


class IdeaOut(Out):
    id: int
    name: str
    description: str
    technologies: list[str]
    status: IdeaStatus
    published: bool
    image_url: str
    created_at: datetime
    updated_at: datetime


class IdeaPage(BaseModel):
    items: list[IdeaOut]
    total: int
    page: int
    page_size: int


class ContactIn(In):
    name: Text(120, 2)
    email: EmailStr = Field(max_length=254)
    subject: Text(160) = ""
    message: Text(5000, 10)
    website: str = Field("", max_length=500)  # honeypot: humans never see or fill it


class MessageOut(Out):
    id: int
    name: str
    email: str
    subject: str
    message: str
    is_read: bool
    created_at: datetime


class MessagePage(BaseModel):
    items: list[MessageOut]
    total: int
    unread: int
    page: int
    page_size: int


class MessageUpdate(In):
    is_read: bool


class Detail(BaseModel):
    detail: str


class RecentItem(BaseModel):
    kind: str
    id: int
    name: str
    at: datetime


class Overview(BaseModel):
    projects: int
    skills: int
    ideas: int
    messages: int
    unread_messages: int
    recent_projects: list[RecentItem]
    recently_updated: list[RecentItem]
