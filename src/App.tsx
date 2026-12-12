import { Navigate, Route, Routes } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { AppShell } from "./components/AppShell";
import { LoginPage } from "./pages/Login";
import { RegisterPage } from "./pages/Register";
import { DashboardPage } from "./pages/Dashboard";
import { MetricsPage } from "./pages/MetricsPage";
import { SettingsPage } from "./pages/Settings";
import { TemplatesPage } from "./pages/Templates";
import { CampaignsPage } from "./pages/Campaigns";
import { SocialMediaPage } from "./pages/SocialMedia";
import { CampaignDetailPage } from "./pages/CampaignDetail";
import { ContactsPage } from "./pages/Contacts";
import { BotsPage } from "./pages/Bots";
import { IntegrationsPage } from "./pages/Integrations";
import { GoogleReviewsPage } from "./pages/GoogleReviews";
import { GooglePhotosPage } from "./pages/GooglePhotos";
import { GoogleBusinessOverviewPage } from "./pages/GoogleBusinessOverview";
import { GooglePerformancePage } from "./pages/GooglePerformance";
import { GoogleProfilePage } from "./pages/GoogleProfile";
import { GooglePostsPage } from "./pages/GooglePosts";
import { GoogleQuestionsPage } from "./pages/GoogleQuestions";
import { FlowsPage } from "./pages/Flows";
import { AiAgentPage } from "./pages/AiAgent";
import { InboxPage } from "./inbox/InboxPage";
import { ConversationView } from "./inbox/ConversationView";
import { InstagramInboxPage } from "./pages/InstagramInbox";
import { InstagramCommentsPage } from "./pages/InstagramComments";
import { FacebookInboxPage } from "./pages/FacebookInbox";
import { FacebookCommentsPage } from "./pages/FacebookComments";
import { LegalRedirect } from "./pages/Legal";
import { StoreInviteQRPage } from "./pages/StoreInviteQRPage";
import { StoreInviteFormPage } from "./pages/StoreInviteFormPage";
import { PublicReviewPage } from "./pages/PublicReviewPage";
import { AiTemplateGeneratorPage } from "./pages/AiTemplateGenerator";

export function App() {
  return (
    <Routes>
      {/* Public legal pages: must resolve before RequireAuth, otherwise a direct
          hit redirects to /login (and App Review cannot reach them). */}
      <Route path="/privacy-policy" element={<LegalRedirect doc="privacy" />} />
      <Route path="/privacy-policy.html" element={<LegalRedirect doc="privacy" />} />
      <Route path="/terms-of-service" element={<LegalRedirect doc="terms" />} />
      <Route path="/terms-of-service.html" element={<LegalRedirect doc="terms" />} />
      <Route path="/terms" element={<LegalRedirect doc="terms" />} />
      <Route path="/data-deletion" element={<LegalRedirect doc="deletion" />} />
      <Route path="/data-deletion-instructions" element={<LegalRedirect doc="deletion" />} />
      <Route path="/data-deletion.html" element={<LegalRedirect doc="deletion" />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/store-invite/:slug" element={<StoreInviteFormPage />} />
      <Route path="/review/:slug" element={<PublicReviewPage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/inbox" element={<InboxPage />}>
          <Route index element={<ConversationView />} />
          <Route path=":conversationId" element={<ConversationView />} />
        </Route>
        <Route path="/instagram" element={<InstagramInboxPage />} />
        <Route path="/instagram/:conversationId" element={<InstagramInboxPage />} />
        <Route path="/comments" element={<InstagramCommentsPage />} />
        <Route path="/facebook" element={<FacebookInboxPage />} />
        <Route path="/facebook/:conversationId" element={<FacebookInboxPage />} />
        <Route path="/facebook/comments" element={<FacebookCommentsPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/metrics" element={<MetricsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/ai-template" element={<AiTemplateGeneratorPage />} />
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/campaigns/:campaignId" element={<CampaignDetailPage />} />
        <Route path="/social" element={<SocialMediaPage />} />
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/bots" element={<BotsPage />} />
        <Route path="/ai" element={<AiAgentPage />} />
        <Route path="/integrations" element={<IntegrationsPage />} />
        <Route path="/google-business" element={<GoogleBusinessOverviewPage />} />
        <Route path="/google-business/performance" element={<GooglePerformancePage />} />
        <Route path="/google-business/profile" element={<GoogleProfilePage />} />
        <Route path="/google-business/posts" element={<GooglePostsPage />} />
        <Route path="/google-business/questions" element={<GoogleQuestionsPage />} />
        <Route path="/reviews" element={<GoogleReviewsPage />} />
        <Route path="/photos" element={<GooglePhotosPage />} />
        <Route path="/flows" element={<FlowsPage />} />
        <Route path="/store-invite-qr" element={<StoreInviteQRPage />} />
      </Route>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
