import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from conftest import make_settings


def test_combined_conditions_and_missing_evidence(app_client):
    with TestClient(app_client) as api:
        def ask(text):
            return api.post("/v1/recipes/ask", json={"text": text}).json()

        result = ask("想吃豆腐，少油、不辣，20 分钟内做好")
        assert result["status"] == "retrieved"
        assert [item["name"] for item in result["results"]] == ["香菇烧豆腐"]
        assert ask("豆腐，少油、不辣，19分钟内")["status"] == "no_match"
        assert ask("花生过敏，推荐一道快手菜")["status"] == "skipped"


@pytest.mark.parametrize(("bad_reference", "expected"), [(False, "assisted"), (True, "retrieved")])
def test_rag_with_source_citations(tmp_path, bad_reference, expected):
    app = create_app(make_settings(tmp_path, maas_api_url="https://api.deepseek.com/chat/completions",
                                   maas_api_key="test", maas_model="deepseek-flash"))
    prompts = []

    def reply(request):
        prompt = json.loads(json.loads(request.content)["messages"][-1]["content"])
        prompts.append(prompt)
        if "candidates" in prompt:
            assert list(prompt["candidates"]) == ["recipe-mushroom-tofu"]
            content = {"choices": [{"id": "recipe-mushroom-tofu", "reason": "用时20分钟，每人份添加油5毫升。",
                                    "evidence": [0, 99 if bad_reference else 3]}]}
        else:
            content = {"dishNames": [], "ingredients": ["豆腐"], "excludedIngredients": ["鸡蛋"],
                       "maxMinutes": 20, "lowOil": True, "nonSpicy": True, "features": [], "unsupported": []}
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(content)}}]})

    app.state.maas.client = httpx.Client(transport=httpx.MockTransport(reply))
    with TestClient(app) as api:
        result = api.post("/v1/recipes/ask", json={"text": "给我挑一道二十分钟内的豆腐菜，少油不辣，别放鸡蛋"}).json()
    assert result["status"] == expected
    assert len(prompts) == 2
    item = result["results"][0]
    assert item["source"] == "云循家常菜谱"
    if bad_reference:
        assert item["evidence"] == []
    else:
        assert "20 分钟" in item["evidence"][0]
        assert "5 毫升" in item["evidence"][1]
