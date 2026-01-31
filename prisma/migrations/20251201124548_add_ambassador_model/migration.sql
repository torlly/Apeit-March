/*
  Warnings:

  - You are about to drop the column `referrerId` on the `access_codes` table. All the data in the column will be lost.
  - You are about to drop the column `referrerWallet` on the `access_codes` table. All the data in the column will be lost.
  - Added the required column `ambassadorId` to the `access_codes` table without a default value. This is not possible if the table is not empty.
  - Added the required column `ambassadorWallet` to the `access_codes` table without a default value. This is not possible if the table is not empty.

*/
-- CreateTable
CREATE TABLE "ambassadors" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "walletAddress" TEXT NOT NULL,
    "chain" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "totalReferrals" INTEGER NOT NULL DEFAULT 0,
    "totalEarnings" DECIMAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_access_codes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "ambassadorId" TEXT NOT NULL,
    "ambassadorWallet" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "access_codes_ambassadorId_fkey" FOREIGN KEY ("ambassadorId") REFERENCES "ambassadors" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_access_codes" ("code", "createdAt", "id", "isActive", "updatedAt", "usedCount") SELECT "code", "createdAt", "id", "isActive", "updatedAt", "usedCount" FROM "access_codes";
DROP TABLE "access_codes";
ALTER TABLE "new_access_codes" RENAME TO "access_codes";
CREATE UNIQUE INDEX "access_codes_code_key" ON "access_codes"("code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "ambassadors_email_key" ON "ambassadors"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ambassadors_walletAddress_key" ON "ambassadors"("walletAddress");
