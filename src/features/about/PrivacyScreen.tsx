import { pageContent, pageToolbar, spacing } from '../theme/spacing';
import { Link } from 'expo-router';
import { useContext } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { creator } from '../brand';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language } from '../i18n/messages';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { BackButton } from '../navigation/PageHeader';
import { createThemedStyles } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';

const updated = '2026-12-19';

const sections = [
  {
    en: ['Where your data stays', 'GrowFi stores records on your device or in this browser. You can use it without an online account. GrowFi does not send your financial records to the developer, sell them or use them for advertising. Your device or browser may make its own backups.'],
    bn: ['তথ্য কোথায় থাকে', 'GrowFi আপনার ডিভাইসে বা এই ব্রাউজারে হিসাব রাখে। অনলাইন অ্যাকাউন্ট ছাড়াই ব্যবহার করতে পারেন। GrowFi আপনার আর্থিক তথ্য ডেভেলপারকে পাঠায় না, বিক্রি করে না এবং বিজ্ঞাপনে ব্যবহার করে না। ডিভাইস বা ব্রাউজার নিজস্ব ব্যাকআপ রাখতে পারে।'],
    de: ['Wo deine Daten bleiben', 'GrowFi speichert Einträge auf deinem Gerät oder in diesem Browser. Du brauchst kein Onlinekonto. GrowFi übermittelt deine Finanzdaten weder an den Entwickler noch verkauft oder nutzt es sie für Werbung. Dein Gerät oder Browser kann eigene Sicherungen erstellen.'],
  },
  {
    en: ['What you enter', 'GrowFi uses balances, transactions, loans, budgets, investments and goals to calculate totals, reports and progress. Records can include names, account numbers, nominees and notes. Your profile, photos, language and theme personalize the app.'],
    bn: ['আপনার দেওয়া তথ্য', 'ব্যালেন্স, লেনদেন, ধার, বাজেট, বিনিয়োগ ও লক্ষ্য থেকে GrowFi মোট হিসাব, রিপোর্ট ও অগ্রগতি দেখায়। এসব রেকর্ডে নাম, অ্যাকাউন্ট নম্বর, নমিনি ও নোট থাকতে পারে। প্রোফাইল, ছবি, ভাষা ও থিম দিয়ে অ্যাপটি নিজের মতো সাজাতে পারেন।'],
    de: ['Deine Eingaben', 'GrowFi nutzt Kontostände, Buchungen, Darlehen, Budgets, Anlagen und Ziele für Summen, Berichte und Fortschrittsanzeigen. Einträge können Namen, Kontonummern, Begünstigte und Notizen enthalten. Profil, Fotos, Sprache und Design passen die App an dich an.'],
  },
  {
    en: ['Photos, files and reminders', 'GrowFi copies images and investment documents you select. If you allow notifications, the app schedules reminders on your phone. Goal names, payment dates or milestones may appear on the lock screen. You can hide previews or revoke permissions in device settings.'],
    bn: ['ছবি, ফাইল ও রিমাইন্ডার', 'আপনার বেছে নেওয়া ছবি ও বিনিয়োগের নথির কপি রাখে GrowFi। নোটিফিকেশনের অনুমতি দিলে ফোনে রিমাইন্ডার সেট হয়। লক স্ক্রিনে লক্ষ্যের নাম, পেমেন্টের তারিখ বা মাইলফলক দেখা যেতে পারে। ফোনের সেটিংস থেকে প্রিভিউ লুকাতে বা অনুমতি তুলে নিতে পারেন।'],
    de: ['Fotos, Dateien und Erinnerungen', 'GrowFi kopiert ausgewählte Bilder und Anlageunterlagen. Wenn du Benachrichtigungen erlaubst, plant die App lokale Erinnerungen. Zielnamen, Zahlungstermine oder Meilensteine können auf dem Sperrbildschirm erscheinen. In den Geräteeinstellungen kannst du Vorschauen ausblenden oder Berechtigungen entziehen.'],
  },
  {
    en: ['App lock on mobile', 'The optional lock stores PIN verification data separately in secure device storage. Your phone checks your fingerprint or face and returns the result to GrowFi. The app does not receive biometric images. App lock does not encrypt financial records or exported files.'],
    bn: ['মোবাইলে অ্যাপ লক', 'অ্যাপ লক চালু করলে পিন যাচাইয়ের তথ্য ডিভাইসের সুরক্ষিত স্টোরেজে আলাদা থাকে। ফোন আঙুলের ছাপ বা মুখ যাচাই করে GrowFi-কে ফল জানায়। অ্যাপটি আঙুলের ছাপ বা মুখের ছবি পায় না। অ্যাপ লক আর্থিক রেকর্ড বা এক্সপোর্ট করা ফাইল এনক্রিপ্ট করে না।'],
    de: ['App-Sperre auf dem Smartphone', 'Die optionale Sperre legt die Daten zur PIN-Prüfung separat im sicheren Gerätespeicher ab. Dein Gerät prüft Fingerabdruck oder Gesicht und meldet GrowFi das Ergebnis. Die App erhält keine biometrischen Bilder. Die Sperre verschlüsselt weder Finanzdaten noch exportierte Dateien.'],
  },
  {
    en: ['Backups and sharing', 'GrowFi keeps a recovery copy and up to three daily backups locally. JSON backups include your profile, settings, records and attachments, but exclude app lock credentials. Anyone with a backup or CSV report can read it. Store files privately. If you share a file or open an external link, the receiving service applies its own privacy policy.'],
    bn: ['ব্যাকআপ ও শেয়ার', 'GrowFi ডিভাইসে একটি রিকভারি কপি ও সর্বোচ্চ তিন দিনের ব্যাকআপ রাখে। JSON ব্যাকআপে প্রোফাইল, সেটিংস, হিসাব ও সংযুক্ত ফাইল থাকে। অ্যাপ লকের তথ্য থাকে না। ব্যাকআপ বা CSV রিপোর্ট হাতে পেলে যে কেউ পড়তে পারে। ফাইল ব্যক্তিগত জায়গায় রাখুন। ফাইল শেয়ার করলে বা বাইরের লিংক খুললে সংশ্লিষ্ট সেবার গোপনীয়তা নীতি প্রযোজ্য হয়।'],
    de: ['Sicherungen und Weitergabe', 'GrowFi hält lokal eine Wiederherstellungskopie und bis zu drei Tagessicherungen vor. JSON-Sicherungen enthalten Profil, Einstellungen, Einträge und Anhänge, aber keine Zugangsdaten der App-Sperre. Jeder mit Zugriff auf eine Sicherung oder einen CSV-Bericht kann sie lesen. Bewahre Dateien privat auf. Beim Teilen oder Öffnen externer Links gilt die Datenschutzrichtlinie des jeweiligen Dienstes.'],
  },
  {
    en: ['Keeping and deleting data', 'Records stay until you change, replace or delete them. Older versions may remain in backups. In Profile, reset finance data to clear records and local backups. A full reset also clears your profile and preferences. Disable App lock separately with your PIN. Delete exported files and other copies wherever you saved them.'],
    bn: ['তথ্য রাখা ও মুছে ফেলা', 'পরিবর্তন, প্রতিস্থাপন বা মুছে ফেলা পর্যন্ত রেকর্ড থাকে। ব্যাকআপে পুরোনো তথ্য থাকতে পারে। প্রোফাইল থেকে আর্থিক তথ্য রিসেট করলে হিসাব ও স্থানীয় ব্যাকআপ মুছে যায়। সম্পূর্ণ রিসেট করলে প্রোফাইল ও পছন্দের সেটিংসও মুছে যায়। পিন দিয়ে অ্যাপ লক আলাদাভাবে বন্ধ করুন। এক্সপোর্ট করা ফাইল ও অন্য কপি যেখানে রেখেছেন সেখান থেকে মুছুন।'],
    de: ['Aufbewahrung und Löschung', 'Einträge bleiben erhalten, bis du sie änderst, ersetzt oder löschst. Ältere Fassungen können in Sicherungen bleiben. Setze im Profil die Finanzdaten zurück, um Einträge und lokale Sicherungen zu löschen. Ein vollständiges Zurücksetzen entfernt auch Profil und Einstellungen. Deaktiviere die App-Sperre separat mit deiner PIN. Lösche Exporte und weitere Kopien an ihren Speicherorten.'],
  },
  {
    en: ['Privacy questions', 'The developer’s public GitHub profile is linked below. Never post your PIN, financial details or backups publicly.'],
    bn: ['গোপনীয়তা নিয়ে প্রশ্ন', 'নিচে ডেভেলপারের প্রকাশ্য GitHub প্রোফাইলের লিংক রয়েছে। পিন, আর্থিক তথ্য বা ব্যাকআপ কখনো প্রকাশ্যে পোস্ট করবেন না।'],
    de: ['Fragen zum Datenschutz', 'Unten findest du das öffentliche GitHub-Profil des Entwicklers. Veröffentliche niemals deine PIN, Finanzdaten oder Sicherungen.'],
  },
] satisfies Record<Language, [string, string]>[];

export function PrivacyScreen() {
  const { t, language, formatLoanDate } = useLanguage();
  const inset = useContext(BottomNavigationInset);
  const s = useStyles();
  return (
    <SafeAreaView edges={['left', 'right']} style={s.screen}>
      <View style={s.toolbar}>
        <BackButton fallback="/profile" />
        <Text accessibilityRole="header" style={s.title}>{t('Privacy Policy')}</Text>
      </View>
      <ScrollView contentContainerStyle={[s.content, { paddingBottom: inset + 28 }]}>
        <Text style={s.updated}>{t('Last updated {date}', { date: formatLoanDate(updated) })}</Text>
        {sections.map(section => {
          const [heading, body] = section[language];
          return <View key={section.en[0]} style={s.section}>
            <Text accessibilityRole="header" style={s.heading}>{heading}</Text>
            <Text selectable style={s.body}>{body}</Text>
          </View>;
        })}
        <Link href={creator.links.github as `https://${string}`} style={s.link}>{creator.name} · GitHub ↗</Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  toolbar: pageToolbar,
  title: { ...typography.toolbarTitle, flex: 1, color: c.ink },
  content: { ...pageContent, gap: spacing.section },
  updated: { ...typography.caption, color: c.muted },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.cardDivider, paddingTop: 16, gap: 7 },
  heading: { ...typography.sectionTitle, color: c.ink },
  body: { ...typography.reading, color: c.ink },
  link: { ...typography.cardTitle, color: c.primary, paddingVertical: 14 },
}));
