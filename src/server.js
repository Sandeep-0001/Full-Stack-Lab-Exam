const express = require("express");
const mongoose = require("mongoose");
const validator = require("validator");
const ShortUrl = require("./models/ShortUrl");

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/url_shortener";

function isValidUrl(value) {
  return validator.isURL(value, {
    protocols: ["http", "https"],
    require_protocol: true,
  });
}

function normalizeAlias(value) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return undefined;
  }

  const trimmed = String(value).trim();
  return trimmed === "" ? undefined : trimmed;
}

function parseExpiryDate(value) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || value === "") {
    return null;
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return "INVALID";
  }

  return parsedDate;
}

function isExpired(expiryDate) {
  return Boolean(expiryDate && expiryDate.getTime() <= Date.now());
}

function isDuplicateKeyError(error, keyName) {
  return error && error.code === 11000 && error.keyPattern && error.keyPattern[keyName];
}

async function findByIdOrAlias(id) {
  return ShortUrl.findOne({
    $or: [{ shortId: id }, { customAlias: id }],
  });
}

app.post("/shorten", async (req, res) => {
  try {
    const { originalUrl } = req.body;

    if (!originalUrl || !isValidUrl(String(originalUrl))) {
      return res.status(400).json({ error: "A valid originalUrl is required." });
    }

    const customAlias = normalizeAlias(req.body.customAlias);
    const parsedExpiry = parseExpiryDate(req.body.expiryDate);

    if (parsedExpiry === "INVALID") {
      return res.status(400).json({ error: "expiryDate must be a valid date." });
    }

    const payload = {
      originalUrl: String(originalUrl),
    };

    if (customAlias !== undefined) {
      payload.customAlias = customAlias;
    }

    if (parsedExpiry !== undefined && parsedExpiry !== null) {
      payload.expiryDate = parsedExpiry;
    }

    const created = await ShortUrl.create(payload);
    return res.status(201).json(created);
  } catch (error) {
    if (isDuplicateKeyError(error, "customAlias")) {
      return res.status(409).json({ error: "customAlias must be unique." });
    }

    return res.status(500).json({ error: "Internal server error." });
  }
});

app.get("/:id", async (req, res) => {
  try {
    const entry = await findByIdOrAlias(req.params.id);

    if (!entry) {
      return res.status(404).json({ error: "Short URL not found." });
    }

    if (isExpired(entry.expiryDate)) {
      return res.status(410).json({ error: "Short URL has expired." });
    }

    await ShortUrl.updateOne({ _id: entry._id }, { $inc: { clickCount: 1 } });
    return res.redirect(302, entry.originalUrl);
  } catch (error) {
    return res.status(500).json({ error: "Internal server error." });
  }
});

app.patch("/:id", async (req, res) => {
  try {
    const entry = await findByIdOrAlias(req.params.id);

    if (!entry) {
      return res.status(404).json({ error: "Short URL not found." });
    }

    const updates = {};

    if (Object.prototype.hasOwnProperty.call(req.body, "originalUrl")) {
      const newOriginal = req.body.originalUrl;
      if (!newOriginal || !isValidUrl(String(newOriginal))) {
        return res.status(400).json({ error: "originalUrl must be a valid URL." });
      }
      updates.originalUrl = String(newOriginal);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "customAlias")) {
      updates.customAlias = normalizeAlias(req.body.customAlias);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, "expiryDate")) {
      const parsedExpiry = parseExpiryDate(req.body.expiryDate);
      if (parsedExpiry === "INVALID") {
        return res.status(400).json({ error: "expiryDate must be a valid date." });
      }
      updates.expiryDate = parsedExpiry;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No updatable fields provided." });
    }

    entry.set(updates);
    const saved = await entry.save();
    return res.status(200).json(saved);
  } catch (error) {
    if (isDuplicateKeyError(error, "customAlias")) {
      return res.status(409).json({ error: "customAlias must be unique." });
    }

    return res.status(500).json({ error: "Internal server error." });
  }
});

async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI);
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to MongoDB", error);
    process.exit(1);
  }
}

startServer();
