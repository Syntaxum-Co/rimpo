"""How a message asks an agent about a file, and the file its event describes."""

import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, ValidationError

FILE_KEY = "com.rimpo.agent.file"
MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_FILE_NAME = 80
MIMETYPES = {
    "csv": "text/csv",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}
# Characters some system does not allow in a file name.
RESERVED = re.compile(r'[\\/:*?"<>|]')


class FileRequest(BaseModel):
    """Version 1. The person's client sends it after saying what goes to the provider."""

    version: Literal[1]
    event_id: Annotated[str, StringConstraints(pattern=r"^\$\S{1,254}$")]
    # For the Gateway's own words when it refuses.
    language: Annotated[str, StringConstraints(max_length=35)] | None = None


def read_file_request(content: dict) -> FileRequest | None:
    """The file a message asks about, if any. A malformed request, or one whose message
    does not reply to that file for all to see, raises ValueError."""
    if FILE_KEY not in content:
        return None
    request = FileRequest.model_validate(content[FILE_KEY])
    relation = content.get("m.relates_to")
    reply = relation.get("m.in_reply_to") if isinstance(relation, dict) else None
    if not isinstance(reply, dict) or reply.get("event_id") != request.event_id:
        raise ValueError("the message does not reply to the file it asks about")
    return request


class Key(BaseModel):
    kty: Literal["oct"]
    alg: Literal["A256CTR"]
    ext: Literal[True]
    k: Annotated[str, StringConstraints(max_length=64)]
    key_ops: Annotated[list[str], Field(max_length=8)]


class EncryptedFile(BaseModel):
    v: Literal["v2"]
    url: str
    key: Key
    iv: Annotated[str, StringConstraints(max_length=64)]
    hashes: dict[str, str] = Field(max_length=8)


class Info(BaseModel):
    size: int | None = None


class FileContent(BaseModel):
    msgtype: Literal["m.file"]
    body: str = ""
    filename: str | None = None
    url: str | None = None
    file: EncryptedFile | None = None
    info: Info = Field(default_factory=Info)

    @property
    def name(self) -> str:
        return clean_name(self.filename or self.body)


def read_file_content(content: object) -> FileContent | None:
    try:
        return FileContent.model_validate(content)
    except ValidationError:
        return None


def clean_name(name: str) -> str:
    """One line without anything invisible, such as marks that reverse the text and make
    one extension look like another."""
    name = "".join(character for character in name if character.isprintable())
    return " ".join(name.split())[:200]


def file_name(name: str, kind: str) -> str:
    """The name a model chose for a file, safe to save on any system."""
    name = RESERVED.sub("-", clean_name(name)).strip(" .")
    stem = re.sub(r"(\.(csv|xlsx|xlsm|xls|tsv|txt))+$", "", name, flags=re.IGNORECASE)
    return f"{stem[:MAX_FILE_NAME].strip(' .') or 'file'}.{kind}"
