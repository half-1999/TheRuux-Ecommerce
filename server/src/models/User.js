import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['customer', 'admin'],
      default: 'customer',
    },
    status: {
      type: String,
      enum: ['active', 'disabled'],
      default: 'active',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 32,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'undisclosed'],
      default: 'undisclosed',
    },
    dateOfBirth: {
      type: String,
      default: null,
    },
    weddingAnniversary: {
      type: String,
      default: null,
    },
    marketingConsent: {
      type: Boolean,
      default: false,
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 32,
      unique: true,
      sparse: true,
    },
    jobTitle: { type: String, trim: true, maxlength: 80, default: '' },
    department: { type: String, trim: true, maxlength: 80, default: '' },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    employeeId: { type: String, trim: true, maxlength: 40, default: '' },
    lastLoginAt: { type: Date, default: null },
    refreshTokenHash: {
      type: String,
      default: null,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      default: null,
      select: false,
    },
    totpEnabled: {
      type: Boolean,
      default: false,
    },
    totpSecret: {
      type: String,
      default: null,
      select: false,
    },
    totpTempSecret: {
      type: String,
      default: null,
      select: false,
    },
  },
  { timestamps: true },
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone ?? null,
    gender: this.gender || 'undisclosed',
    dateOfBirth: this.dateOfBirth || null,
    weddingAnniversary: this.weddingAnniversary || null,
    marketingConsent: Boolean(this.marketingConsent),
    username: this.username || null,
    jobTitle: this.jobTitle || '',
    department: this.department || '',
    company: this.company || '',
    employeeId: this.employeeId || '',
    status: this.status,
    createdAt: this.createdAt || null,
    updatedAt: this.updatedAt || null,
    lastLoginAt: this.lastLoginAt || null,
    totpEnabled: Boolean(this.totpEnabled),
  };
};

export const User = mongoose.model('User', userSchema);
