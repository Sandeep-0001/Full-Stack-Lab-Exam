const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");

const shortUrlSchema = new mongoose.Schema({
  originalUrl: {
    type: String,
    required: true,
    trim: true,
  },
  shortId: {
    type: String,
    required: true,
    unique: true,
    default: () => uuidv4().slice(0, 8),
    index: true,
  },
  customAlias: {
    type: String,
    unique: true,
    sparse: true,
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  expiryDate: {
    type: Date,
  },
  clickCount: {
    type: Number,
    default: 0,
  },
});

module.exports = mongoose.model("ShortUrl", shortUrlSchema);
