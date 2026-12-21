from bson.errors import BSONError
from pymongo.errors import DuplicateKeyError

from .autonomous_tools.registry import Principal, Tool, matches_query


class MongoToolRegistry:
    def __init__(self, database):
        self.tools = database.autonomous_tools
        self.runs = database.autonomous_tool_metrics

    async def initialize(self):
        await self.tools.create_index([("owner.workspace", 1), ("owner.user", 1)])
        await self.tools.create_index(
            [("owner.workspace", 1), ("published.allowed_users", 1)]
        )

    @staticmethod
    def decode(data: dict) -> Tool:
        data["id"] = data.pop("_id")
        return Tool.model_validate(data)

    async def get(self, identifier: str) -> Tool | None:
        data = await self.tools.find_one({"_id": identifier})
        return self.decode(data) if data else None

    async def search(
        self, principal: Principal, query: str, limit: int, after: str = ""
    ) -> list[Tool]:
        matches = []
        async with self.tools.find(
            {
                "owner.workspace": principal.workspace,
                "_id": {"$gt": after},
                "$or": [
                    {"owner.user": principal.user},
                    {"published.allowed_users": principal.user},
                ],
            },
        ).sort("_id") as cursor:
            async for data in cursor:
                tool = self.decode(data)
                if matches_query(tool, principal, query):
                    matches.append(tool)
                    if len(matches) >= limit:
                        break
        return matches

    async def save(self, tool: Tool, expected: int | None) -> bool:
        try:
            return await self.write(tool, expected)
        except (OverflowError, UnicodeEncodeError, BSONError):
            # JSON examples can hold values BSON cannot, such as very large integers.
            # The run goes on: the model sees this like any other invalid draft.
            raise ValueError(
                "tool definition contains values that cannot be stored"
            ) from None

    async def write(self, tool: Tool, expected: int | None) -> bool:
        data = tool.model_dump(mode="json")
        data["_id"] = data.pop("id")
        if expected is None:
            try:
                await self.tools.insert_one(data)
            except DuplicateKeyError:
                return False
            return True
        result = await self.tools.replace_one(
            {"_id": tool.id, "revision": expected}, data
        )
        return result.matched_count == 1

    async def record(self, identifier: str, version: int, success: bool) -> None:
        await self.runs.update_one(
            {"_id": f"{identifier}:{version}"},
            {"$inc": {"success" if success else "failure": 1}},
            upsert=True,
        )

    async def metrics(self, identifier: str, version: int) -> dict[str, int]:
        data = await self.runs.find_one({"_id": f"{identifier}:{version}"}) or {}
        success, failure = data.get("success", 0), data.get("failure", 0)
        return {"executions": success + failure, "success": success, "failure": failure}
