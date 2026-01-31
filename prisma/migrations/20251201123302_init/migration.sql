-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "walletAddress" TEXT NOT NULL,
    "chain" TEXT NOT NULL,
    "totalVolume" DECIMAL NOT NULL DEFAULT 0,
    "cashbackEligible" DECIMAL NOT NULL DEFAULT 0,
    "cashbackAmount" DECIMAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "referredBy" TEXT,
    "accessCode" TEXT,
    "isApeItWallet" BOOLEAN NOT NULL DEFAULT false,
    "joinDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivity" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "access_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "referrerId" TEXT NOT NULL,
    "referrerWallet" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "access_codes_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userWallet" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "gasFee" DECIMAL NOT NULL DEFAULT 0,
    "chain" TEXT NOT NULL,
    "transactionHash" TEXT NOT NULL,
    "timestamp" DATETIME NOT NULL,
    "isTaxWallet" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "transactions_userWallet_fkey" FOREIGN KEY ("userWallet") REFERENCES "users" ("walletAddress") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cashbacks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "userWallet" TEXT NOT NULL,
    "amount" DECIMAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "processedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "cashbacks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cashbacks_id_fkey" FOREIGN KEY ("id") REFERENCES "transactions" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "cashback_splits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cashbackId" TEXT NOT NULL,
    "refereeId" TEXT NOT NULL,
    "refereeWallet" TEXT NOT NULL,
    "refereeAmount" DECIMAL NOT NULL,
    "referrerId" TEXT,
    "referrerWallet" TEXT,
    "referrerAmount" DECIMAL NOT NULL DEFAULT 0,
    "totalCashback" DECIMAL NOT NULL,
    "transactionId" TEXT,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "cashback_splits_cashbackId_fkey" FOREIGN KEY ("cashbackId") REFERENCES "cashbacks" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cashback_splits_refereeId_fkey" FOREIGN KEY ("refereeId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "cashback_splits_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "monthly_reports" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "totalVolume" DECIMAL NOT NULL DEFAULT 0,
    "totalGasFees" DECIMAL NOT NULL DEFAULT 0,
    "totalCashback" DECIMAL NOT NULL DEFAULT 0,
    "totalRefereeAmount" DECIMAL NOT NULL DEFAULT 0,
    "totalReferrerAmount" DECIMAL NOT NULL DEFAULT 0,
    "transactionCount" INTEGER NOT NULL DEFAULT 0,
    "eligibleUsersCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "calculatedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "tax_wallets" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "address" TEXT NOT NULL,
    "chain" TEXT NOT NULL,
    "totalVolume" DECIMAL NOT NULL DEFAULT 0,
    "transactionCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "admins" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "users_walletAddress_key" ON "users"("walletAddress");

-- CreateIndex
CREATE UNIQUE INDEX "users_accessCode_key" ON "users"("accessCode");

-- CreateIndex
CREATE UNIQUE INDEX "access_codes_code_key" ON "access_codes"("code");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_transactionHash_key" ON "transactions"("transactionHash");

-- CreateIndex
CREATE UNIQUE INDEX "cashback_splits_cashbackId_key" ON "cashback_splits"("cashbackId");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_reports_month_year_key" ON "monthly_reports"("month", "year");

-- CreateIndex
CREATE UNIQUE INDEX "tax_wallets_address_key" ON "tax_wallets"("address");

-- CreateIndex
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");
