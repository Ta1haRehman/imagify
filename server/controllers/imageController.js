import axios from "axios";
import userModel from "../models/userModel.js";

export const generateImage = async (req, res) => {
  let creditReserved = false;
  let userId;

  try {
    ({ userId } = req.body ?? {});
    const { prompt } = req.body ?? {};
    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ success: false, message: "Missing Details" });
    }

    const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = process.env;
    if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
      console.error("Cloudflare image generation credentials are not configured.");
      return res.status(500).json({ success: false, message: "Image generation is not configured" });
    }

    const user = await userModel.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (user.creditBalance <= 0) {
      return res.status(400).json({
        success: false,
        message: "No Credit Balance",
        creditBalance: user.creditBalance,
      });
    }

    const reservedUser = await userModel.findOneAndUpdate(
      { _id: userId, creditBalance: { $gt: 0 } },
      { $inc: { creditBalance: -1 } },
      { new: true },
    );
    if (!reservedUser) {
      const currentUser = await userModel.findById(userId);
      if (!currentUser) {
        return res.status(404).json({ success: false, message: "User not found" });
      }
      return res.status(400).json({
        success: false,
        message: "No Credit Balance",
        creditBalance: currentUser.creditBalance,
      });
    }
    creditReserved = true;

    const { data } = await axios.post(
      `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      { prompt: prompt.trim() },
      {
        headers: { Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}` },
        timeout: 120000,
      },
    );
    if (typeof data?.result?.image !== "string" || !data.result.image) {
      throw new Error("Image provider returned no image");
    }

    const resultImage = `data:image/jpeg;base64,${data.result.image}`;
    return res.json({
      success: true,
      message: "Image Generated",
      creditBalance: reservedUser.creditBalance,
      resultImage,
    });
  } catch (error) {
    console.error("Image generation failed:", error);
    if (creditReserved) {
      try {
        await userModel.findByIdAndUpdate(userId, { $inc: { creditBalance: 1 } });
      } catch (refundError) {
        console.error("Could not refund image generation credit:", refundError);
      }
    }

    const status = axios.isAxiosError(error) ? 502 : 500;
    return res.status(status).json({
      success: false,
      message: axios.isAxiosError(error)
        ? "Image generation service failed"
        : "Unable to generate image",
    });
  }
};
