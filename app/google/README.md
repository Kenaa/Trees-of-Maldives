# The Google part

This is what receives records, lets you approve them, and puts them on the site. It costs nothing and runs in your own Google account.

It takes about half an hour to set up, and you only do it once. You need a computer, your Google account and your GitHub account.

## Before you start

The key you make in step 2 lets the script change this repository. Keep it to yourself: do not paste it into a chat, an email or a file here.

The script publishes to the branch named in `BRANCH`, which is `main` unless you say otherwise. If the new app is not on `main` yet, set `BRANCH` in step 3.

## 1. Make the script

1. Open [script.google.com](https://script.google.com) and choose **New project**. Name it "Last Trees".
2. Delete what is in `Code.gs` and paste in everything from [Code.gs](Code.gs).
3. Next to **Files**, choose **+**, then **HTML**. Name it `Admin`. Delete what is in it and paste in everything from [Admin.html](Admin.html).
4. Open **Project Settings** (the cog) and tick **Show "appsscript.json" manifest file in editor**. Go back to the editor, open `appsscript.json` and paste in everything from [appsscript.json](appsscript.json).
5. Save.

## 2. Make a key for GitHub

1. On GitHub, open **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, and choose **Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick `Trees-of-Maldives`.
3. Under **Permissions**, set **Contents** to **Read and write**. Leave everything else alone.
4. Choose how long it lasts. When it runs out, the dashboard says so and you make a new one. Nothing is lost in between.
5. Copy the key. GitHub shows it only once.

## 3. Give the script its settings

In **Project Settings**, under **Script properties**, add:

| Property | Value |
| --- | --- |
| `GITHUB_TOKEN` | the key from step 2 |
| `BRANCH` | only if the app is not on `main`: the name of its branch |

## 4. Run it once

1. In the editor, choose `setup` in the list next to **Run**, then choose **Run**.
2. Google asks for permission. It warns that it has not checked this app, because you made it yourself. Choose **Advanced**, then **Go to Last Trees**.
3. The log at the bottom ends with the address of your new Sheet. It has three tabs: **Submissions**, **Trees** and **Log**. Your photographs go to a private folder in Drive.

## 5. Put it online, twice

The same script needs two addresses: one that anyone can send records to, and one that only you can open.

**For records**

1. Choose **Deploy**, **New deployment**, and pick **Web app** with the cog.
2. Description: `records`. Execute as: **Me**. Who has access: **Anyone**.
3. Choose **Deploy** and copy the address ending in `/exec`.

**For the dashboard**

1. Choose **Deploy**, **New deployment** again, and **Web app** again.
2. Description: `dashboard`. Execute as: **Me**. Who has access: **Only myself**.
3. Choose **Deploy** and copy this address too. Open it on your phone and add it to your home screen.
4. Back in **Script properties**, add `DASHBOARD_URL` with this address. The emails about new records will then link to it.

## 6. Keep the first address for the app

The app is built with the address for records, under the name `VITE_SUBMIT_URL`. It is not a secret. Until the app has it, records stay on people's phones and the app says that sending is not switched on yet.

## 7. Try it

Once the app has the address, send a record from it, then open the dashboard. Approve the record, and it should be on the site a few minutes later. To take it off again, open **Published** in the dashboard and choose **Hide**.

## Every day

- **A new record arrives.** You get an email, at most one every half hour. Turn them off by adding the property `MAIL` with the value `off`.
- **Something in a published record is wrong.** Correct its row in the **Trees** tab, then open **Published** in the dashboard and choose **Send changes in the Sheet to the site**. If a cell has something in it that the app cannot use, the dashboard names the row and nothing changes on the site.
- **The dashboard says "Approved, but not on the site yet".** Your approval is safe. Read the reason under it, then choose **Send to the site**.
- **Someone else should be able to approve.** The dashboard only opens for you. To share it, both the deployment and the property `ADMINS` have to change, and Google only tells the script who is asking when you are all in the same Google Workspace.

Please do not delete rows from the **Trees** tab. Write `yes` under `hidden` instead. Numbers are never used twice, so old links keep working.

## Bringing across the old form's records

If records are still waiting in the old "Tree submissions" Sheet, run `importOld` from the editor in the same way as `setup`. It puts them in the dashboard for you to review. It does not change the old Sheet, and running it twice does not make copies.

## When Code.gs or Admin.html changes here

Paste the new version into the editor and save. Then choose **Deploy**, **Manage deployments**, and for each of the two choose the pencil, **New version**, **Deploy**. The addresses stay the same.

## What is kept where

| What | Where | Who can see it |
| --- | --- | --- |
| Names of contributors who gave one | The Sheet and the site | Everyone, as credit |
| Email addresses | The Sheet and the dashboard | Only you |
| Photographs that are waiting or rejected | Your Drive folder | Only you |
| Approved photographs and records | This repository and the site | Everyone, for good: hiding a tree takes it off the site, but GitHub keeps the history |

## Limits

Google lets a free account's script run for up to 6 minutes at a time and answer 30 people at once. The script itself takes up to 120 records an hour and stops at 500 waiting for review. When it is full, phones keep their records and try again later.
