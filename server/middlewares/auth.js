import jwt from "jsonwebtoken";

const userAuth = (req, res, next) => {
  const { token } = req.headers;
  if (!token || Array.isArray(token)) {
    return res.status(401).json({ success: false, message: "Not Authorized. Login Again" });
  }

  try {
    const tokenDecode = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof tokenDecode === "string" || !tokenDecode.id) {
      return res.status(401).json({ success: false, message: "Not Authorized. Login Again" });
    }

    req.body = { ...req.body, userId: tokenDecode.id };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Not Authorized. Login Again" });
  }
};

export default userAuth;
