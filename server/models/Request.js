import mongoose from 'mongoose';

export const REQUEST_CATEGORIES = [
  'plumbing',
  'electrical',
  'hvac',
  'appliance',
  'other',
];

export const REQUEST_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export const REQUEST_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];

const commentSchema = new mongoose.Schema(
  {
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const statusHistorySchema = new mongoose.Schema(
  {
    from: {
      type: String,
      enum: [null, ...REQUEST_STATUSES],
      default: null,
    },
    to: {
      type: String,
      enum: REQUEST_STATUSES,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const requestSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 100,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
    },
    category: {
      type: String,
      required: true,
      enum: REQUEST_CATEGORIES,
    },
    priority: {
      type: String,
      enum: REQUEST_PRIORITIES,
      default: 'medium',
    },
    status: {
      type: String,
      enum: REQUEST_STATUSES,
      default: 'Open',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    comments: {
      type: [commentSchema],
      default: [],
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

requestSchema.index({ title: 'text', description: 'text' });
requestSchema.index({ status: 1 });
requestSchema.index({ createdBy: 1 });

const Request = mongoose.model('Request', requestSchema);

export default Request;
