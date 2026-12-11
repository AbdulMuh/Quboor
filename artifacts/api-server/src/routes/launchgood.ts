import { Router, type IRouter } from "express";
import {
  GetLaunchGoodCampaignDetailsParams,
  GetLaunchGoodCampaignDetailsResponse,
  SearchLaunchGoodCampaignsQueryParams,
  SearchLaunchGoodCampaignsResponse,
} from "@workspace/api-zod";
import {
  LaunchGoodNotConfiguredError,
  getLaunchGoodCampaignDetails,
  searchLaunchGoodCampaigns,
} from "../lib/launchgood";

const router: IRouter = Router();

router.get("/launchgood/campaigns", async (req, res): Promise<void> => {
  const query = SearchLaunchGoodCampaignsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  try {
    const campaigns = await searchLaunchGoodCampaigns(query.data.q.trim());
    res
      .set("Cache-Control", "public, max-age=60")
      .json(SearchLaunchGoodCampaignsResponse.parse({ campaigns }));
  } catch (error) {
    if (error instanceof LaunchGoodNotConfiguredError) {
      res.status(503).json({ error: "LaunchGood search is not configured yet." });
      return;
    }

    req.log.warn({ errorName: error instanceof Error ? error.name : "UnknownError" }, "LaunchGood campaign search failed");
    res.status(502).json({ error: "LaunchGood search is temporarily unavailable." });
  }
});

router.get("/launchgood/campaigns/:id", async (req, res): Promise<void> => {
  const params = GetLaunchGoodCampaignDetailsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  try {
    const details = await getLaunchGoodCampaignDetails(params.data.id);
    res
      .set("Cache-Control", "public, max-age=300")
      .json(GetLaunchGoodCampaignDetailsResponse.parse(details));
  } catch (error) {
    if (error instanceof LaunchGoodNotConfiguredError) {
      res.status(503).json({ error: "LaunchGood search is not configured yet." });
      return;
    }

    req.log.warn({ errorName: error instanceof Error ? error.name : "UnknownError" }, "LaunchGood campaign details failed");
    res.status(502).json({ error: "Campaign details are temporarily unavailable." });
  }
});

export default router;
