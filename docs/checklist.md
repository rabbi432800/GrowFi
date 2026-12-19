# GrowFi মোবাইল রিলিজ চেকলিস্ট

## Phase 1 — Code Cleanup & Data Accuracy

- [x] 01. Personal Data ও Demo Data আলাদা করা
- [x] 02. অপ্রয়োজনীয় ও অব্যবহৃত কোড পরিষ্কার করা
- [x] 03. Emergency Fund ও Financial Pulse Sync
- [x] 04. Data Validation ও Corrupted Data Recovery

## Phase 2 — Backup & Security

- [x] 05. সম্পূর্ণ Data Backup ও Export
- [x] 06. Data Restore ও Import
- [x] 07. Automatic Backup
- [x] 08. PIN ও Fingerprint App Lock
- [ ] 09. Sensitive Data Encryption (ব্যবহারকারীর সিদ্ধান্তে আপাতত স্থগিত)

## Phase 3 — Incomplete Features

- [x] 10. About GrowFi পেজ সম্পূর্ণ করা
- [x] 11. বাংলা, ইংরেজি ও জার্মান ভাষা সম্পূর্ণ করা
- [x] 12. Privacy Policy তৈরি
- [x] 13. First-time User Guide

## Phase 4 — Final UI & UX Review

- [ ] 14. সব পেজের Typography ও Spacing Review
  - ২০টি রুটের কোড রিভিউ ও শেয়ার্ড টাইপোগ্রাফি এবং হেডারের স্পেসিং সংশোধন করা হয়েছে। ডিভাইসে বাংলা, ইংরেজি ও জার্মান লেখার লাইন ভাঙা ও কেটে যাওয়া যাচাই বাকি।
- [ ] 15. Dark Mode ও Light Mode Review
  - দুই থিমে কার্ডের বর্ডার, চার্ট, ব্যাজ ও ইনপুটের হিন্ট সংশোধন করা হয়েছে। কনট্রাস্ট টেস্ট পাস করেছে। ডিভাইসে থিম বদলে যাচাই বাকি।
- [ ] 16. Loading, Empty State ও Error Handling Review
  - হিসাব লোডের অপেক্ষা, ব্যর্থতার বার্তা ও পুনরায় চেষ্টার ব্যবস্থা এক করা হয়েছে। Activity, Protected Money ও Dream Goals-এ ফল না মিললে ফিল্টার মুছতে পারবেন। ডিভাইসে যাচাই বাকি।
- [ ] 17. Mobile Responsiveness ও Performance Review
  - ছোট স্ক্রিন ও বড় ফন্টের জন্য ড্যাশবোর্ড, অ্যাকাউন্ট ও লেনদেনের লেআউট বদলানো হয়েছে। Activity ও Protected Money-তে FlatList ব্যবহার করা হয়েছে। ডিভাইসে স্ক্রল, মেমোরি ও ফ্রেম রেট যাচাই বাকি।

## Phase 5 — Production & APK

- [x] 18. Android Package ID ও Production Configuration
  - `rabbi.p1.GrowFi`, সংস্করণ `1.0.0`, `versionCode` ১। Android সিস্টেম ব্যাকআপ বন্ধ। GrowFi-এর ব্যাকআপ ও এক্সপোর্ট চালু আছে। Expo কনফিগারেশন ও Android বান্ডল যাচাই করা হয়েছে।
- [ ] 19. EAS Setup ও App Signing
  - `apk` ও `production` প্রোফাইল যাচাই করা হয়েছে। EAS-এ প্রজেক্ট লিংক ও Android সাইনিং কী যাচাই বাকি।
- [ ] 20. Standalone APK Build
- [ ] 21. Real Device Testing ও Notification Verification
  - পুরোনো Android সংস্করণেও ছবি নির্বাচন, ডকুমেন্ট ও ব্যাকআপ ইমপোর্ট এবং এক্সপোর্ট পরীক্ষা করুন।
- [ ] 22. পুরোনো ডেটা Migration ও Final Verification
