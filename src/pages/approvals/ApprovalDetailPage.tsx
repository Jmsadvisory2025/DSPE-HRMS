import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useAppDispatch } from "@/store/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { theme } from "@/config/theme";
import {
  ArrowLeft,
  ExternalLink,
  Calendar,
  Mail,
  FileText,
  IndianRupee,
  Clock,
  User,
  Eye,
  Pencil,
  Save,
  X,
  Loader2,
  Send,
  BarChart3,
  FileClock,
  Building,
  CheckCircle2,
  MessageSquare,
  Briefcase,
  Phone,
  MapPin,
  GraduationCap,
  CalendarClock,
  Video,
  Download,
  Bell,
  AlertCircle,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { setApplicationDetail } from "@/redux/slices/approvalSlice";
import { ReviewActionModal } from "./components/ReviewActionModal";
import { approvalActions, candidateActions, positionActions } from "@/redux/actions";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface Application {
  id: string;
  candidate_name: string;
  candidate_email: string;
  candidate_contact: string;
  candidate_experience: string;
  candidate_current_profile: string;
  candidate_current_company: string;
  candidate_current_location: string;
  candidate_skills: string[];
  candidate_education: string[];
  job_title: string;
  status: string;
  stage_name: string | null;
  share_date: string;
  created_at: string;
  current_ctc: string;
  expected_ctc: string;
  notice_period: string;
  synopsis: string;
  submitted_by: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  candidate_cv: string;
  interview_schedule: any | null;
  manager_review_status: string;
  manager_review_notes: string;
}

interface GroupedResponse {
  job_id: string;
  job_title: string;
  applications: Application[];
}

interface TrackerPreviewData {
  tracker_preview: Record<string, any>[];
  columns: string[];
}

const getApplicationApprovalMeta = (app: {
  manager_review_status?: string;
  interview_schedule?: { manager_approval_status?: string } | null;
}) => {
  const reviewStatus = app.manager_review_status?.toLowerCase();
  const interviewStatus =
    app.interview_schedule?.manager_approval_status?.toLowerCase();

  const isPending =
    reviewStatus === "pending" || interviewStatus === "pending";
  const isRejected =
    !isPending &&
    (reviewStatus === "rejected" || interviewStatus === "rejected");
  const isApproved =
    !isPending &&
    !isRejected &&
    (reviewStatus === "accepted" ||
      reviewStatus === "approved" ||
      interviewStatus === "approved");

  const label =
    interviewStatus === "pending" && reviewStatus !== "pending"
      ? "Interview Pending"
      : interviewStatus === "rejected" && reviewStatus !== "rejected"
        ? "Interview Rejected"
        : interviewStatus === "approved" && reviewStatus === "accepted"
          ? "Interview Approved"
          : app.manager_review_status || "Pending";

  const color = isPending
    ? theme.warning
    : isApproved
      ? theme.success
      : theme.destructive;

  const background = isPending
    ? theme.warningSoft
    : isApproved
      ? theme.successSoft
      : theme.destructiveSoft;

  return { isPending, isApproved, isRejected, label, color, background };
};

const ApprovalDetailPage = () => {
  const { applicationId: jobId } = useParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isRecruiter } = useAuth();

  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") as "all" | "pending" | "accepted" | "rejected" | null;

  const [data, setData] = useState<GroupedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "pending" | "accepted" | "rejected">(
    initialTab && ["all", "pending", "accepted", "rejected"].includes(initialTab) ? initialTab : "all"
  );
  const [jobTitle, setJobTitle] = useState<string>("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [targetAppId, setTargetAppId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<
    "accepted" | "rejected" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);

  // Tracker preview state
  const [trackerData, setTrackerData] = useState<
    Record<string, TrackerPreviewData>
  >({});
  const [trackerLoading, setTrackerLoading] = useState<Record<string, boolean>>(
    {},
  );
  const [trackerOpen, setTrackerOpen] = useState<Record<string, boolean>>({});
  const [trackerEditing, setTrackerEditing] = useState<Record<string, boolean>>(
    {},
  );
  const [trackerEditData, setTrackerEditData] = useState<
    Record<string, Record<string, any>>
  >({});
  const [trackerSaving, setTrackerSaving] = useState<Record<string, boolean>>(
    {},
  );
  const [trackerExtraCols, setTrackerExtraCols] = useState<
    Record<string, { key: string; value: string }[]>
  >({});

  // Tracker Confirm Modal State
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [appIdToConfirm, setAppIdToConfirm] = useState<string | null>(null);

  // Send to Client State
  const [selectedApps, setSelectedApps] = useState<Set<string>>(new Set());
  const [sendingToClient, setSendingToClient] = useState(false);
  const [sendClientModalOpen, setSendClientModalOpen] = useState(false);
  const [ccEmails, setCcEmails] = useState("");

  // Email Preview State
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailHtml, setEmailHtml] = useState("");

  // Bulk Reject State
  const [bulkRejectModalOpen, setBulkRejectModalOpen] = useState(false);
  const [bulkRejectNotes, setBulkRejectNotes] = useState("");
  const [bulkRejecting, setBulkRejecting] = useState(false);

  // Past Jobs State
  const [pastJobsModalOpen, setPastJobsModalOpen] = useState(false);
  const [pastJobsLoading, setPastJobsLoading] = useState(false);
  const [pastJobsData, setPastJobsData] = useState<any[]>([]);
  const [pastJobsCandidateName, setPastJobsCandidateName] = useState<string>("");

  // Synopsis Editing State
  const [editingSynopsisId, setEditingSynopsisId] = useState<string | null>(null);
  const [synopsisValue, setSynopsisValue] = useState("");
  const [synopsisSaving, setSynopsisSaving] = useState(false);

  // Export State
  const [exportLoading, setExportLoading] = useState(false);

  // Client Reminder State
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);

  // Interview Schedule Approval State
  const [interviewReviewLoading, setInterviewReviewLoading] = useState<
    Record<string, "approved" | "rejected" | null>
  >({});

  const handleInterviewScheduleReview = (
    app: Application,
    status: "approved" | "rejected",
  ) => {
    setInterviewReviewLoading((prev) => ({ ...prev, [app.id]: status }));

    dispatch({
      type: positionActions.APPROVE_INTERVIEW_SCHEDULE,
      method: "POST",
      endPoint: `/api/v1/candidates/applications/${app.id}/approve-interview-schedule/`,
      auth: true,
      body: { status },
      setLoading: () => {},
      getResponse: () => {
        setInterviewReviewLoading((prev) => ({ ...prev, [app.id]: null }));
        toast.success(
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">{app.candidate_name}</span>
            <span className="text-sm opacity-80">
              Interview schedule{" "}
              {status === "approved" ? "approved" : "rejected"}
            </span>
          </div>,
        );
        fetchDetail();
      },
      getError: (err: any) => {
        setInterviewReviewLoading((prev) => ({ ...prev, [app.id]: null }));
        const errorData = err?.response?.data;
        toast.error(
          `Failed to ${status === "approved" ? "approve" : "reject"} schedule: ${
            errorData?.message || errorData?.detail || "Unknown error"
          }`,
        );
      },
    });
  };

  const handleFetchPastJobs = (appId: string, candidateName: string) => {
    setPastJobsModalOpen(true);
    setPastJobsLoading(true);
    setPastJobsData([]);
    setPastJobsCandidateName(candidateName);

    dispatch({
      type: approvalActions.FETCH_APPLICATION_DETAIL,
      method: "GET",
      endPoint: `/api/v1/candidates/applications/${appId}/`,
      auth: true,
      setLoading: (val: boolean) => setPastJobsLoading(val),
      getResponse: (res: any) => {
        if (res && res.past_jobs) {
          setPastJobsData(res.past_jobs);
        }
      },
      getError: (err: any) => {
        console.error("Failed to fetch past jobs", err);
        toast.error("Failed to fetch past jobs for this candidate.");
      },
    });
  };

  const fetchDetail = () => {
    if (jobId) {
      dispatch({
        type: approvalActions.FETCH_GROUPED_APPROVALS,
        method: "GET",
        endPoint: `/api/v1/candidates/applications/grouped-approval-queue/?job=${jobId}${activeTab !== "all" ? `&manager_review_status=${activeTab}` : ""}`,
        auth: true,
        setLoading: (val: boolean) => setLoading(val),
        getResponse: (res: GroupedResponse[]) => {
          if (res && res.length > 0) {
            const group = res[0];
            setJobTitle(group.job_title);
            // Sort applications so pending ones (profile or interview schedule) are first
            if (group.applications && Array.isArray(group.applications)) {
              group.applications.sort((a, b) => {
                const aPending = getApplicationApprovalMeta(a).isPending;
                const bPending = getApplicationApprovalMeta(b).isPending;
                if (aPending && !bPending) return -1;
                if (!aPending && bPending) return 1;
                return 0;
              });
            }
            setData(group);
            dispatch(setApplicationDetail(group));
          } else {
            setData(null);
            dispatch(setApplicationDetail(null));
          }
        },
        getError: (err: any) => console.error("Error fetching approvals:", err),
      });
    }
  };

const handleExportSelected = () => {
  if (selectedApps.size === 0) return;
  dispatch({
    type: candidateActions.EXPORT_CANDIDATES,
    method: "GET",
    endPoint: `/api/v1/candidates/export/?application_ids=${Array.from(selectedApps).join(",")}&job_id=${jobId}`,
    auth: true,
    responseType: "blob",
    setLoading: (val: boolean) => setExportLoading(val),
    getResponse: (res: any) => {
      const blob = new Blob([res], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `candidates_export_${new Date().getTime()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Successfully exported candidates!");
    },
    getError: (err: any) => {
      console.error("Failed to export candidates:", err);
      toast.error("Failed to export candidates. Please try again.");
    },
  });
};

const handleClientReminder = () => {
  if (selectedApps.size === 0) return;
  dispatch({
    type: approvalActions.CLIENT_REMINDER,
    method: "POST",
    endPoint: "/api/v1/candidates/applications/client-reminder/",
    auth: true,
    body: { application_ids: Array.from(selectedApps) },
    setLoading: (val: boolean) => setSendingReminder(val),
    getResponse: (res: any) => {
      if (res?.errors && res.errors.length > 0) {
        toast.error(
          <div className="flex flex-col gap-1">
            <span className="font-semibold">
              {res.message || "Partial Success"}
            </span>
            <ul className="list-disc pl-4 text-sm opacity-90">
              {res.errors.map((err: string, i: number) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>,
          { duration: 6000 },
        );
      } else {
        toast.success(
          res?.message || "Successfully sent reminders to client!",
        );
      }
      setSelectedApps(new Set());
      setReminderModalOpen(false);
    },
    getError: (err: any) => {
      console.error("Failed to send client reminder:", err);
      const errorData = (err as any)?.response?.data;
      toast.error(
        errorData?.message || errorData?.detail || "Failed to send reminder. Please try again.",
      );
    },
  });
};

const handleBulkReview = (status: "accepted" | "rejected") => {
  if (selectedApps.size === 0) return;
  setSendingToClient(true);
  dispatch({
    type: approvalActions.REVIEW_APPLICATION,
    method: "POST",
    endPoint: "/api/v1/candidates/applications/bulk-review/",
    auth: true,
    body: { application_ids: Array.from(selectedApps), status },
    setLoading: (val: boolean) => {
      if (!val) setSendingToClient(false);
    },
    getResponse: (res: any) => {
      toast.success(res?.message || `Successfully bulk ${status} applications`);
      setSelectedApps(new Set());
      fetchDetail();
    },
    getError: (err: any) => {
      console.error("Failed bulk review:", err);
      const errorData = (err as any)?.response?.data;
      toast.error(errorData?.message || errorData?.detail || errorData?.error || "Failed to bulk review. Please try again.");
    },
  });
};

  const handleToggleSelect = (appId: string) => {
    setSelectedApps((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) {
        next.delete(appId);
      } else {
        next.add(appId);
      }
      return next;
    });
  };

  const handleFetchEmailPreview = () => {
    if (selectedApps.size === 0) return;
    setLoadingPreview(true);

    dispatch({
      type: approvalActions.SEND_TO_CLIENT,
      method: "POST",
      endPoint: "/api/v1/candidates/applications/preview-client-submission/",
      auth: true,
      body: { 
        application_ids: Array.from(selectedApps),
        header_color: theme.accent,
        text_color: theme.textPrimary
      },
      setLoading: (val: boolean) => setLoadingPreview(val),
      getResponse: (res: any) => {
        setEmailSubject(res?.subject || "");
        setEmailMessage(res?.plain_message || "");
        setEmailHtml(res?.html_message || "");
        setSendClientModalOpen(true);
      },
      getError: (err: any) => {
        console.error("Failed to fetch email preview:", err);
        const errorData = err?.response?.data;
        toast.error(
          errorData?.message ||
            errorData?.detail ||
            errorData?.error ||
            "Failed to load email preview",
        );
      },
    });
  };

  const handleSendToClient = () => {
    if (selectedApps.size === 0) return;

    const parsedCcEmails = ccEmails
      .split(",")
      .map((email) => email.trim())
      .filter((email) => email !== "");

    const isResend = activeTab === "accepted";

    dispatch({
      type: approvalActions.SEND_TO_CLIENT,
      method: "POST",
      endPoint: isResend 
        ? "/api/v1/candidates/applications/resend-client/" 
        : "/api/v1/candidates/applications/send-to-client/",
      auth: true,
      body: { 
        application_ids: Array.from(selectedApps),
        ...(parsedCcEmails.length > 0 ? { cc_emails: parsedCcEmails } : {}),
        subject_override: emailSubject,
        text_override: emailMessage
      },
      setLoading: (val: boolean) => setSendingToClient(val),
      getResponse: (res: any) => {
        if (res?.errors && res.errors.length > 0) {
          toast.error(
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                {res.message || "Partial Success"}
              </span>
              <ul className="list-disc pl-4 text-sm opacity-90">
                {res.errors.map((err: string, i: number) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>,
            { duration: 6000 },
          );
        } else {
          toast.success(
            res?.message || (isResend ? "Trackers successfully resent to the client!" : "Trackers successfully sent to the client!"),
          );
        }

        if (!isResend) {
          // Automatically mark them as accepted
          const appsToAccept = Array.from(selectedApps);
          dispatch({
            type: approvalActions.REVIEW_APPLICATION,
            method: "POST",
            endPoint: "/api/v1/candidates/applications/bulk-review/",
            auth: true,
            body: { application_ids: appsToAccept, status: "accepted" },
            setLoading: () => {}, // silent
            getResponse: () => {
              fetchDetail();
            },
            getError: (err: any) => {
              console.error("Failed to auto-accept after sending to client:", err);
              fetchDetail();
            }
          });
        } else {
          fetchDetail();
        }

        setSelectedApps(new Set());
        setCcEmails("");
        setSendClientModalOpen(false);
      },
      getError: (err: any) => {
        console.error("Failed to send trackers:", err);
        const errorData = err?.response?.data;
        if (errorData?.errors && Array.isArray(errorData.errors)) {
          toast.error(
            <div className="flex flex-col gap-1">
              <span className="font-semibold">
                {errorData.message || "Failed to send"}
              </span>
              <ul className="list-disc pl-4 text-sm opacity-90">
                {errorData.errors.map((errMsg: string, i: number) => (
                  <li key={i}>{errMsg}</li>
                ))}
              </ul>
            </div>,
            { duration: 6000 },
          );
        } else {
          toast.error(
            errorData?.message ||
              errorData?.detail ||
              errorData?.error ||
              "Failed to send trackers to the client",
          );
        }
      },
    });
  };

  // Add a ref to track if it's the initial load so we don't fetch twice when opening
  const initialPreviewFetch = useRef(true);

  // Live Preview Debounce
  useEffect(() => {
    if (!sendClientModalOpen) {
       initialPreviewFetch.current = true;
       return;
    }
    
    // Skip the first run right after the modal opens, since we already fetched it
    if (initialPreviewFetch.current) {
       initialPreviewFetch.current = false;
       return;
    }

    const timer = setTimeout(() => {
      dispatch({
        type: approvalActions.SEND_TO_CLIENT,
        method: "POST",
        endPoint: "/api/v1/candidates/applications/preview-client-submission/",
        auth: true,
        body: { 
          application_ids: Array.from(selectedApps),
          header_color: theme.accent,
          text_color: theme.textPrimary,
          subject_override: emailSubject,
          text_override: emailMessage
        },
        setLoading: () => {}, // silent background fetch
        getResponse: (res: any) => {
          setEmailHtml(res?.html_message || "");
        },
        getError: (err: any) => {
          console.error("Live preview update failed:", err);
        },
      });
    }, 500);

    return () => clearTimeout(timer);
  }, [emailSubject, emailMessage, sendClientModalOpen]);

  useEffect(() => {
    fetchDetail();
    setSelectedApps(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, jobId, activeTab]);

  const handleActionClick = (
    appId: string,
    type: "accepted" | "rejected",
  ) => {
    setTargetAppId(appId);
    setActionType(type);
    setModalOpen(true);
  };

  const handleBulkReject = () => {
    if (selectedApps.size === 0) return;
    setBulkRejecting(true);

    dispatch({
      type: approvalActions.REVIEW_APPLICATION,
      method: "POST",
      endPoint: `/api/v1/candidates/applications/bulk-review/`,
      auth: true,
      body: { 
        application_ids: Array.from(selectedApps), 
        status: "rejected", 
        notes: bulkRejectNotes 
      },
      setLoading: (val: boolean) => {
        if (!val) setBulkRejecting(false);
      },
      getResponse: () => {
        toast.success("Candidates rejected successfully");
        setBulkRejectModalOpen(false);
        setBulkRejectNotes("");
        setSelectedApps(new Set());
        fetchDetail();
      },
      getError: (err: any) => {
        console.error("Bulk reject failed:", err);
        toast.error("Failed to reject candidates");
      },
    });
  };

  const submitAction = (notes: string) => {
    if (!targetAppId || !actionType) return;
    setSubmitting(true);

    dispatch({
      type: approvalActions.REVIEW_APPLICATION,
      method: "POST",
      endPoint: `/api/v1/candidates/applications/${targetAppId}/review/`,
      auth: true,
      body: { status: actionType, notes },
      setLoading: (val: boolean) => {
        if (!val) setSubmitting(false);
      },
      getResponse: () => {
        setModalOpen(false);
        fetchDetail();
      },
      getError: (err: any) => console.error("Action failed:", err),
    });
  };
  const handleEditSynopsis = (appId: string, currentSynopsis: string) => {
    setEditingSynopsisId(appId);
    setSynopsisValue(currentSynopsis || "");
  };

  const handleSaveSynopsis = (appId: string) => {
    setSynopsisSaving(true);
    dispatch({
      type: approvalActions.UPDATE_APPLICATION,
      method: "PATCH",
      endPoint: `/api/v1/candidates/applications/${appId}/`,
      auth: true,
      body: { synopsis: synopsisValue },
      setLoading: (val: boolean) => {
        if (!val) setSynopsisSaving(false);
      },
      getResponse: () => {
        toast.success("Synopsis updated successfully");
        setEditingSynopsisId(null);
        fetchDetail();
      },
      getError: (err: any) => {
        console.error("Failed to update synopsis:", err);
        toast.error("Failed to update synopsis");
      },
    });
  };

  // ── Tracker Preview ──────────────────────────────────────────
  const handlePreviewTracker = (appId: string) => {
    // Toggle open/close
    if (trackerOpen[appId]) {
      setTrackerOpen((prev) => ({ ...prev, [appId]: false }));
      setTrackerEditing((prev) => ({ ...prev, [appId]: false }));
      return;
    }

    setTrackerLoading((prev) => ({ ...prev, [appId]: true }));
    setTrackerOpen((prev) => ({ ...prev, [appId]: true }));

    dispatch({
      type: approvalActions.PREVIEW_TRACKER,
      method: "POST",
      endPoint: "/api/v1/clients/tracker-formats/preview/",
      auth: true,
      body: { application_ids: [appId] },
      setLoading: (val: boolean) =>
        setTrackerLoading((prev) => ({ ...prev, [appId]: val })),
      getResponse: (res: TrackerPreviewData) => {
        setTrackerData((prev) => ({ ...prev, [appId]: res }));
      },
      getError: (err: any) => {
        console.error("Tracker preview failed:", err);
        setTrackerOpen((prev) => ({ ...prev, [appId]: false }));

        const status = err?.response?.status;
        const errMsg =
          err?.response?.data?.error ||
          err?.response?.data?.detail ||
          err?.response?.data?.message ||
          "Failed to load tracker preview";

        if (status === 404 || errMsg.toLowerCase().includes("not found")) {
          toast.warning(errMsg);
        } else {
          toast.error(errMsg);
        }
      },
    });
  };

  const handleStartEdit = (appId: string) => {
    const preview = trackerData[appId];
    if (!preview || !preview.tracker_preview[0]) return;

    // Clone the preview row into editable state
    const row = { ...preview.tracker_preview[0] };
    setTrackerEditData((prev) => ({ ...prev, [appId]: row }));
    setTrackerExtraCols((prev) => ({ ...prev, [appId]: [] }));
    setTrackerEditing((prev) => ({ ...prev, [appId]: true }));
  };

  const handleCancelEdit = (appId: string) => {
    setTrackerEditing((prev) => ({ ...prev, [appId]: false }));
    setTrackerExtraCols((prev) => ({ ...prev, [appId]: [] }));
  };

  const handleAddExtraCol = (appId: string) => {
    setTrackerExtraCols((prev) => ({
      ...prev,
      [appId]: [...(prev[appId] || []), { key: "", value: "" }],
    }));
  };

  const handleRemoveExtraCol = (appId: string, index: number) => {
    setTrackerExtraCols((prev) => ({
      ...prev,
      [appId]: (prev[appId] || []).filter((_, i) => i !== index),
    }));
  };

  const handleExtraColChange = (
    appId: string,
    index: number,
    field: "key" | "value",
    val: string,
  ) => {
    setTrackerExtraCols((prev) => {
      const cols = [...(prev[appId] || [])];
      cols[index] = { ...cols[index], [field]: val };
      return { ...prev, [appId]: cols };
    });
  };

  const handleRemoveExistingCol = (appId: string, col: string) => {
    setTrackerEditData((prev) => {
      const data = { ...prev[appId] };
      delete data[col];
      return { ...prev, [appId]: data };
    });
  };

  const handleEditChange = (appId: string, column: string, value: string) => {
    setTrackerEditData((prev) => ({
      ...prev,
      [appId]: { ...prev[appId], [column]: value },
    }));
  };

  const initiateSaveTracker = (appId: string) => {
    setAppIdToConfirm(appId);
    setConfirmModalOpen(true);
  };

  const handleSaveTracker = () => {
    if (!appIdToConfirm) return;
    const appId = appIdToConfirm;

    const editRow = { ...trackerEditData[appId] };
    if (!editRow) {
      setConfirmModalOpen(false);
      return;
    }

    // Merge extra columns into the row
    const extras = trackerExtraCols[appId] || [];
    extras.forEach((ec) => {
      if (ec.key.trim()) {
        editRow[ec.key.trim()] = ec.value;
      }
    });

    setTrackerSaving((prev) => ({ ...prev, [appId]: true }));

    dispatch({
      type: approvalActions.UPDATE_TRACKER_PREVIEW,
      method: "PATCH",
      endPoint: "/api/v1/clients/tracker-formats/preview-update/",
      auth: true,
      body: {
        tracker_update: [editRow],
      },
      setLoading: (val: boolean) =>
        setTrackerSaving((prev) => ({ ...prev, [appId]: val })),
      getResponse: () => {
        toast.success("Tracker details updated successfully");
        setTrackerEditing((prev) => ({ ...prev, [appId]: false }));
        setConfirmModalOpen(false);
        setAppIdToConfirm(null);
        // Re-fetch the preview to show updated data
        dispatch({
          type: approvalActions.PREVIEW_TRACKER,
          method: "POST",
          endPoint: "/api/v1/clients/tracker-formats/preview/",
          auth: true,
          body: { application_ids: [appId] },
          setLoading: () => {},
          getResponse: (res: TrackerPreviewData) => {
            setTrackerData((prev) => ({ ...prev, [appId]: res }));
          },
          getError: () => {},
        });
      },
      getError: (err: any) => {
        console.error("Tracker update failed:", err);
        toast.error("Failed to update tracker details");
      },
    });
  };

  // ── Render ───────────────────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="icon"
            onClick={() => navigate("/approvals")}
            style={{ borderColor: theme.border, color: theme.textSecondary }}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <div>
            <h1
              className="text-2xl font-bold tracking-tight"
              style={{ color: theme.textPrimary }}
            >
              All Approvals
            </h1>
            <p className="text-sm mt-1" style={{ color: theme.textMuted }}>
              {jobTitle || "Loading..."} • {data?.applications?.length || 0} application
              {data?.applications?.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            // variant="outline"
            className="gap-2"
            onClick={() => navigate(`/positions/${jobId}/pipeline`)}
            // style={{ borderColor: theme.accent + '50', color: theme.accent }}
          >
            <BarChart3 className="size-4" />
            Check Status
          </Button>

          {selectedApps.size > 0 && (
            <>
              <Button
                variant="outline"
                onClick={handleExportSelected}
                disabled={exportLoading}
                className="gap-2"
              >
                {exportLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                Export CSV
              </Button>

              <Button
                variant="outline"
                onClick={() => setReminderModalOpen(true)}
                disabled={sendingReminder}
                className="gap-2"
              >
                {sendingReminder ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Bell className="size-4" />
                )}
                Client Reminder
              </Button>

              {!isRecruiter && (
                <Button
                  variant="outline"
                  onClick={() => setBulkRejectModalOpen(true)}
                  disabled={sendingToClient || exportLoading || sendingReminder}
                  className="gap-2"
                  style={{ color: theme.destructive, borderColor: theme.destructive + '50', background: theme.destructive + '10' }}
                >
                  <X className="size-4" />
                  Reject Candidates
                </Button>
              )}

              <Button
                onClick={handleFetchEmailPreview}
                disabled={sendingToClient || loadingPreview}
                className="gap-2"
                style={{ background: theme.accent }}
              >
                {sendingToClient || loadingPreview ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                {activeTab === "accepted" ? "Resend" : "Send"} {selectedApps.size} to Client
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b" style={{ borderColor: theme.border }}>
        {["all", "pending", "accepted", "rejected"].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            className={`px-6 py-2.5 font-semibold text-sm capitalize border-b-2 transition-colors ${
              activeTab === tab
                ? ""
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
            }`}
            style={{
              borderColor: activeTab === tab ? theme.accent : 'transparent',
              color: activeTab === tab ? theme.accent : undefined,
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div
            className="size-8 border-2 border-t-transparent rounded-full animate-spin mb-4"
            style={{
              borderColor: `${theme.border} transparent ${theme.border} ${theme.border}`,
              borderTopColor: theme.accent,
            }}
          ></div>
          <div className="text-sm font-medium" style={{ color: theme.textMuted }}>
            Loading {activeTab} approvals...
          </div>
        </div>
      ) : !data || !data.applications || data.applications.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="text-sm font-medium" style={{ color: theme.textMuted }}>
            No {activeTab} approvals found for this job.
          </div>
        </div>
      ) : (
      <>
        {/* Select All */}
        {activeTab !== "all" && (
        <div
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg border"
          style={{ background: theme.surfaceHover, borderColor: theme.border }}
        >
          <input
            type="checkbox"
            className="size-4 rounded border-gray-300 cursor-pointer shrink-0"
            checked={
              data.applications.length > 0 &&
              data.applications.every((app) => selectedApps.has(app.id))
            }
            onChange={() => {
              const allIds = data!.applications.map((app) => app.id);
              const allSelected = allIds.every((id) => selectedApps.has(id));
              if (allSelected) {
                setSelectedApps(new Set());
              } else {
                setSelectedApps(new Set(allIds));
              }
            }}
            style={{ accentColor: theme.accent }}
          />
          <span className="text-sm font-medium" style={{ color: theme.textSecondary }}>
            {data.applications.length > 0 &&
            data.applications.every((app) => selectedApps.has(app.id))
              ? `Deselect All (${data.applications.length})`
              : `Select All (${data.applications.length})`}
          </span>
          {selectedApps.size > 0 && (
            <Badge
              className="ml-auto text-xs"
              style={{ background: theme.accentSoft, color: theme.accent, border: 0 }}
            >
              {selectedApps.size} selected
            </Badge>
          )}
        </div>
        )}

      <div className="grid grid-cols-1 gap-6">
        {data.applications.map((app) => (
          <Card
            key={app.id}
            style={{ background: theme.surface, borderColor: theme.border }}
            className="overflow-hidden"
          >
            <CardContent className="p-0">
              <div className="p-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  {/* Candidate Info */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      {activeTab !== "all" && (
                        <input
                          type="checkbox"
                          className="size-4 rounded border-gray-300 cursor-pointer shrink-0"
                          checked={selectedApps.has(app.id)}
                          onChange={() => handleToggleSelect(app.id)}
                          style={{ accentColor: theme.accent }}
                        />
                      )}
                      <h3
                        className="text-lg font-bold"
                        style={{ color: theme.textPrimary }}
                      >
                        {app.candidate_name}
                      </h3>
                      {(() => {
                        const approvalMeta = getApplicationApprovalMeta(app);
                        return (
                          <Badge
                            variant="outline"
                            className="capitalize"
                            style={{
                              color: approvalMeta.color,
                              background: approvalMeta.background,
                              border: 0,
                            }}
                          >
                            {approvalMeta.label}
                          </Badge>
                        );
                      })()}
                    </div>

                    <div
                      className="flex items-center flex-wrap gap-x-3 gap-y-1 text-sm mt-1"
                      style={{ color: theme.textSecondary }}
                    >
                      <span className="flex items-center gap-1.5"><Mail className="size-3.5" /> {app.candidate_email}</span>
                      <span className="hidden sm:inline">•</span>
                      <span className="flex items-center gap-1.5"><Phone className="size-3.5" /> {app.candidate_contact || "Not specified"}</span>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm mt-2" style={{ color: theme.textMuted }}>
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="size-3.5" />
                        <span>{app.candidate_experience || "Not specified"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Building className="size-3.5" />
                        <span className="truncate max-w-[150px]" title={app.candidate_current_company || ""}>{app.candidate_current_company || "Not specified"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="size-3.5" />
                        <span>{app.candidate_current_location || "Not specified"}</span>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-2 text-sm mt-2 pt-2 border-t"
                      style={{ color: theme.textMuted }}
                    >
                      <User className="size-3.5" />
                      <span>
                        Submitted by: {app.submitted_by?.name || "Unknown"}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col md:items-end gap-2">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => window.open(app.candidate_cv, "_blank")}
                        disabled={!app.candidate_cv}
                      >
                        <FileText className="size-3.5" />
                        View Resume
                        <ExternalLink className="size-3" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => handlePreviewTracker(app.id)}
                        style={
                          trackerOpen[app.id]
                            ? {
                                background: theme.accentSoft,
                                borderColor: theme.accent,
                                color: theme.accent,
                              }
                            : {}
                        }
                      >
                        <Eye className="size-3.5" />
                        {trackerOpen[app.id]
                          ? "Hide Tracker"
                          : "Preview Tracker"}
                      </Button>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger 
                            render={
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleFetchPastJobs(app.id, app.candidate_name)}
                              />
                            }
                          >
                            <FileClock className="size-4" />
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Check this candidate's past applications</p>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 p-4 rounded-lg bg-black/5 dark:bg-white/5">
                  <div>
                    <div
                      className="flex items-center gap-1.5 text-xs font-medium mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      <Calendar className="size-3.5" /> Share Date
                    </div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: theme.textPrimary }}
                    >
                      {app.share_date || "N/A"}
                    </div>
                  </div>
                  <div>
                    <div
                      className="flex items-center gap-1.5 text-xs font-medium mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      <IndianRupee className="size-3.5" /> Current CTC
                    </div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: theme.textPrimary }}
                    >
                      {app.current_ctc && app.current_ctc !== "0.00"
                        ? app.current_ctc
                        : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div
                      className="flex items-center gap-1.5 text-xs font-medium mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      <IndianRupee className="size-3.5" /> Expected CTC
                    </div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: theme.textPrimary }}
                    >
                      {app.expected_ctc && app.expected_ctc !== "0.00"
                        ? app.expected_ctc
                        : "N/A"}
                    </div>
                  </div>
                  <div>
                    <div
                      className="flex items-center gap-1.5 text-xs font-medium mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      <Clock className="size-3.5" /> Notice Period
                    </div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: theme.textPrimary }}
                    >
                      {app.notice_period || "N/A"}
                    </div>
                  </div>
                </div>

                {/* Extra Details & Synopsis */}
                <div className="mt-4 space-y-4">
                  <div className="p-3 rounded-md bg-muted/40 text-sm border">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-muted-foreground mr-2">Synopsis:</span>
                      {editingSynopsisId !== app.id && (
                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => handleEditSynopsis(app.id, app.synopsis)}>
                          <Pencil className="size-3 mr-1" /> Edit
                        </Button>
                      )}
                    </div>
                    {editingSynopsisId === app.id ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          className="w-full min-h-[80px] p-2 rounded-md border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-accent"
                          value={synopsisValue}
                          onChange={(e) => setSynopsisValue(e.target.value)}
                          placeholder="Enter synopsis..."
                        />
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setEditingSynopsisId(null)} disabled={synopsisSaving}>Cancel</Button>
                          <Button size="sm" className="h-7 text-xs" onClick={() => handleSaveSynopsis(app.id)} disabled={synopsisSaving} style={{ background: theme.accent }}>
                            {synopsisSaving ? <Loader2 className="size-3 animate-spin mr-1" /> : <Save className="size-3 mr-1" />} Save
                          </Button>
                        </div>
                      </div>
                    ) : app.synopsis ? (
                      <div className="whitespace-pre-wrap mt-1">{app.synopsis}</div>
                    ) : (
                      <div className="text-muted-foreground italic mt-1">Not specified</div>
                    )}
                  </div>

                  {/* Skills & Education */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 rounded-lg border bg-muted/10">
                    {app.candidate_skills && app.candidate_skills.length > 0 ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <CheckCircle2 className="size-3.5" /> Skills
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {app.candidate_skills.map((skill, idx) => (
                            <Badge key={idx} variant="secondary" className="font-normal text-xs bg-background shadow-sm border">{skill}</Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <CheckCircle2 className="size-3.5" /> Skills
                        </div>
                        <p className="text-sm text-muted-foreground">No skills specified</p>
                      </div>
                    )}
                    
                    {app.candidate_education && app.candidate_education.length > 0 ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <GraduationCap className="size-3.5" /> Education
                        </div>
                        <div className="text-sm space-y-2">
                          {app.candidate_education.map((edu, idx) => (
                            <div key={idx} className="flex items-start gap-2">
                              <span className="mt-1.5 size-1.5 rounded-full bg-muted-foreground/50 shrink-0"></span>
                              <span className="text-muted-foreground leading-snug">{edu}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <GraduationCap className="size-3.5" /> Education
                        </div>
                        <p className="text-sm text-muted-foreground">No education details specified</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Interview Schedule */}
                {app.interview_schedule && (
                  <div className="mt-4 p-4 rounded-xl border bg-primary/5 border-primary/20">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="size-4 text-primary" />
                        <span className="text-sm font-bold text-primary">
                          Interview Scheduled
                        </span>
                        {app.interview_schedule.manager_approval_status && (
                          <Badge
                            variant="outline"
                            className="capitalize text-xs font-semibold border-0"
                            style={{
                              color:
                                app.interview_schedule.manager_approval_status?.toLowerCase() ===
                                "approved"
                                  ? theme.success
                                  : app.interview_schedule.manager_approval_status?.toLowerCase() ===
                                      "rejected"
                                    ? theme.destructive
                                    : theme.warning,
                              background:
                                app.interview_schedule.manager_approval_status?.toLowerCase() ===
                                "approved"
                                  ? theme.successSoft
                                  : app.interview_schedule.manager_approval_status?.toLowerCase() ===
                                      "rejected"
                                    ? theme.destructiveSoft
                                    : theme.warningSoft,
                            }}
                          >
                            {app.interview_schedule.manager_approval_status}
                          </Badge>
                        )}
                      </div>

                      {!isRecruiter &&
                        app.interview_schedule.manager_approval_status?.toLowerCase() ===
                          "pending" && (
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs gap-1.5"
                              disabled={Boolean(interviewReviewLoading[app.id])}
                              onClick={() =>
                                handleInterviewScheduleReview(app, "rejected")
                              }
                              style={{
                                borderColor: theme.destructive + "50",
                                color: theme.destructive,
                              }}
                            >
                              {interviewReviewLoading[app.id] === "rejected" ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <XCircle className="size-3.5" />
                              )}
                              Reject Schedule
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 text-xs gap-1.5"
                              disabled={Boolean(interviewReviewLoading[app.id])}
                              onClick={() =>
                                handleInterviewScheduleReview(app, "approved")
                              }
                              style={{
                                background: theme.success,
                                color: "#fff",
                              }}
                            >
                              {interviewReviewLoading[app.id] === "approved" ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="size-3.5" />
                              )}
                              Approve Schedule
                            </Button>
                          </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <div className="text-xs font-medium text-muted-foreground mb-1">Date</div>
                        <div className="text-sm font-medium">{new Date(app.interview_schedule.date).toLocaleDateString()}</div>
                      </div>
                      <div>
                        <div className="text-xs font-medium text-muted-foreground mb-1">Time</div>
                        <div className="text-sm font-medium">{app.interview_schedule.time}</div>
                      </div>
                      <div>
                        <div className="text-xs font-medium text-muted-foreground mb-1">Mode</div>
                        <div className="text-sm font-medium capitalize flex items-center gap-1.5">
                          {app.interview_schedule.mode === 'online' ? <Video className="size-3.5" /> : <Building className="size-3.5" />}
                          {app.interview_schedule.mode}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-medium text-muted-foreground mb-1">Interviewer</div>
                        <div className="text-sm font-medium truncate max-w-[120px]" title={app.interview_schedule.interviewer_name || 'TBD'}>
                          {app.interview_schedule.interviewer_name || 'TBD'}
                        </div>
                      </div>
                    </div>
                    {app.interview_schedule.notes && (
                      <div className="mt-3 pt-3 border-t border-primary/15 text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground mr-1.5">
                          Schedule Notes:
                        </span>
                        {app.interview_schedule.notes}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Tracker Preview Panel ──────────────────────────────── */}
                {trackerOpen[app.id] && (
                  <div
                    className="mt-4 rounded-lg overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
                    style={{ border: `1px solid ${theme.border}` }}
                  >
                    <div
                      className="flex items-center justify-between px-4 py-3"
                      style={{ background: theme.surfaceMuted }}
                    >
                      <h4
                        className="text-sm font-semibold flex items-center gap-2"
                        style={{ color: theme.textPrimary }}
                      >
                        <Eye
                          className="size-4"
                          style={{ color: theme.accent }}
                        />
                        Tracker Details
                      </h4>
                      <div className="flex items-center gap-2">
                        {!trackerEditing[app.id] ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 h-7 text-xs"
                            onClick={() => handleStartEdit(app.id)}
                            disabled={
                              trackerLoading[app.id] || !trackerData[app.id]
                            }
                          >
                            <Pencil className="size-3" /> Edit
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1.5 h-7 text-xs"
                              onClick={() => handleCancelEdit(app.id)}
                              disabled={trackerSaving[app.id]}
                            >
                              <X className="size-3" /> Cancel
                            </Button>
                            <Button
                              size="sm"
                              className="gap-1.5 h-7 text-xs"
                              onClick={() => initiateSaveTracker(app.id)}
                              disabled={trackerSaving[app.id]}
                              style={{ background: theme.accent }}
                            >
                              {trackerSaving[app.id] ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Save className="size-3" />
                              )}
                              {trackerSaving[app.id] ? "Saving..." : "Save"}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {trackerLoading[app.id] ? (
                      <div className="flex items-center justify-center py-8">
                        <Loader2
                          className="size-5 animate-spin"
                          style={{ color: theme.accent }}
                        />
                        <span
                          className="ml-2 text-sm"
                          style={{ color: theme.textMuted }}
                        >
                          Loading tracker...
                        </span>
                      </div>
                    ) : trackerData[app.id] &&
                      trackerData[app.id].columns.length > 0 ? (
                      <div className="p-4 space-y-4">
                        {/* Tracker Receiver Info */}
                        {(trackerData[app.id] as any).tracker_receiver && (
                          <div
                            className="flex items-center gap-3 px-3 py-2 rounded-lg"
                            style={{ background: theme.accentSoft }}
                          >
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                              style={{
                                background: theme.accent,
                                color: theme.accentForeground,
                              }}
                            >
                              {(
                                trackerData[app.id] as any
                              ).tracker_receiver.name
                                ?.charAt(0)
                                ?.toUpperCase()}
                            </div>
                            <div>
                              <div
                                className="text-sm font-semibold"
                                style={{ color: theme.textPrimary }}
                              >
                                {
                                  (trackerData[app.id] as any).tracker_receiver
                                    .name
                                }
                              </div>
                              <div
                                className="text-xs"
                                style={{ color: theme.textMuted }}
                              >
                                {
                                  (trackerData[app.id] as any).tracker_receiver
                                    .email
                                }{" "}
                                • Tracker Receiver
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Preview Table */}
                        {!trackerEditing[app.id] ? (
                          <div
                            className="rounded-lg overflow-hidden"
                            style={{ border: `1px solid ${theme.border}` }}
                          >
                            <table className="w-full">
                              <tbody>
                                {trackerData[app.id].columns.map((col, idx) => {
                                  const value =
                                    trackerData[app.id].tracker_preview[0]?.[
                                      col
                                    ] || "";
                                  return (
                                    <tr
                                      key={col}
                                      style={{
                                        background:
                                          idx % 2 === 0
                                            ? theme.background
                                            : theme.surfaceMuted,
                                      }}
                                    >
                                      <td
                                        className="px-4 py-2.5 text-xs font-semibold capitalize align-top whitespace-nowrap"
                                        style={{
                                          color: theme.textMuted,
                                          width: "160px",
                                          borderRight: `1px solid ${theme.border}`,
                                        }}
                                      >
                                        {col.replace(/_/g, " ")}
                                      </td>
                                      <td
                                        className="px-4 py-2.5 text-sm font-medium align-top"
                                        style={{
                                          color: value
                                            ? theme.textPrimary
                                            : theme.textMuted,
                                          wordBreak: "break-word",
                                        }}
                                      >
                                        {value || "—"}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <>
                            {/* Edit Mode — grid layout */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {Object.keys(trackerEditData[app.id] || {})
                                .filter((k) => k !== "application_id")
                                .map((col) => {
                                  const value =
                                    trackerEditData[app.id]?.[col] || "";
                                  return (
                                    <div key={col} className="space-y-1.5">
                                      <div className="flex items-center justify-between">
                                        <label
                                          className="text-xs font-semibold capitalize"
                                          style={{ color: theme.textMuted }}
                                        >
                                          {col.replace(/_/g, " ")}
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRemoveExistingCol(app.id, col)
                                          }
                                          className="text-xs px-1 rounded hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                                          style={{ color: theme.destructive }}
                                          title="Remove column"
                                          disabled={trackerSaving[app.id]}
                                        >
                                          <X className="size-3" />
                                        </button>
                                      </div>
                                      <Input
                                        value={value}
                                        onChange={(e) =>
                                          handleEditChange(
                                            app.id,
                                            col,
                                            e.target.value,
                                          )
                                        }
                                        className="h-9 text-sm"
                                        style={{
                                          background: theme.background,
                                          borderColor: theme.border,
                                          color: theme.textPrimary,
                                        }}
                                        disabled={trackerSaving[app.id]}
                                      />
                                    </div>
                                  );
                                })}
                            </div>

                            {/* Extra columns */}
                            {(trackerExtraCols[app.id] || []).length > 0 && (
                              <div
                                className="pt-3 mt-3 space-y-3"
                                style={{
                                  borderTop: `1px dashed ${theme.border}`,
                                }}
                              >
                                <p
                                  className="text-xs font-semibold"
                                  style={{ color: theme.accent }}
                                >
                                  New Columns
                                </p>
                                {(trackerExtraCols[app.id] || []).map(
                                  (ec, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-end gap-3"
                                    >
                                      <div className="flex-1 space-y-1">
                                        <label
                                          className="text-xs font-medium"
                                          style={{ color: theme.textMuted }}
                                        >
                                          Column Name
                                        </label>
                                        <Input
                                          value={ec.key}
                                          onChange={(e) =>
                                            handleExtraColChange(
                                              app.id,
                                              idx,
                                              "key",
                                              e.target.value,
                                            )
                                          }
                                          placeholder="e.g. city, age, gender..."
                                          className="h-9 text-sm"
                                          style={{
                                            background: theme.background,
                                            borderColor: theme.border,
                                            color: theme.textPrimary,
                                          }}
                                          disabled={trackerSaving[app.id]}
                                        />
                                      </div>
                                      <div className="flex-1 space-y-1">
                                        <label
                                          className="text-xs font-medium"
                                          style={{ color: theme.textMuted }}
                                        >
                                          Value
                                        </label>
                                        <Input
                                          value={ec.value}
                                          onChange={(e) =>
                                            handleExtraColChange(
                                              app.id,
                                              idx,
                                              "value",
                                              e.target.value,
                                            )
                                          }
                                          placeholder="Enter value..."
                                          className="h-9 text-sm"
                                          style={{
                                            background: theme.background,
                                            borderColor: theme.border,
                                            color: theme.textPrimary,
                                          }}
                                          disabled={trackerSaving[app.id]}
                                        />
                                      </div>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-9 px-2 shrink-0"
                                        onClick={() =>
                                          handleRemoveExtraCol(app.id, idx)
                                        }
                                        disabled={trackerSaving[app.id]}
                                        style={{
                                          borderColor: theme.destructive + "50",
                                          color: theme.destructive,
                                        }}
                                      >
                                        <X className="size-3.5" />
                                      </Button>
                                    </div>
                                  ),
                                )}
                              </div>
                            )}

                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-1.5 h-8 text-xs"
                              onClick={() => handleAddExtraCol(app.id)}
                              disabled={trackerSaving[app.id]}
                              style={{
                                borderColor: theme.accent + "50",
                                color: theme.accent,
                              }}
                            >
                              + Add Column
                            </Button>
                          </>
                        )}
                      </div>
                    ) : (
                      <div
                        className="text-center py-8 text-sm"
                        style={{ color: theme.textMuted }}
                      >
                        No tracker format configured for this client.
                      </div>
                    )}
                  </div>
                )}

                {/* Review Notes */}
                {app.manager_review_notes && (
                  <div
                    className="mt-4 p-3 rounded text-sm border-l-2"
                    style={{
                      background: theme.surfaceMuted,
                      borderColor: theme.accent,
                      color: theme.textSecondary,
                    }}
                  >
                    <span
                      className="font-semibold"
                      style={{ color: theme.textPrimary }}
                    >
                      Review Notes:
                    </span>{" "}
                    {app.manager_review_notes}
                  </div>
                )}
              </div>

              {/* Action Bar (Manager Only) */}
              {/* {!isRecruiter &&
                app.manager_review_status?.toLowerCase() === "pending" && (
                  <div
                    className="flex items-center justify-end gap-3 p-4 border-t"
                    style={{
                      borderColor: theme.border,
                      background: theme.surfaceMuted,
                    }}
                  >
                    Profile :-
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleActionClick(app.id, "rejected")}
                      style={{
                        borderColor: theme.destructive + "50",
                        color: theme.destructive,
                      }}
                    >
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleActionClick(app.id, "accepted")}
                      style={{
                        background: theme.success,
                        color: theme.textInverse,
                      }}
                    >
                      Approve
                    </Button>
                  </div>
                )} */}
            </CardContent>
          </Card>
        ))}
      </div>
      </>
      )}

      <ReviewActionModal
        isOpen={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        onConfirm={submitAction}
        actionType={actionType}
        loading={submitting}
      />

      <Dialog
        open={confirmModalOpen}
        onOpenChange={(open) =>
          !trackerSaving[appIdToConfirm || ""] && setConfirmModalOpen(open)
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Tracker Update</DialogTitle>
            <DialogDescription className="text-base pt-2">
              Please note: When you add or remove any fields in this tracker, it
              will update the tracker format globally for this client's team
              member.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => setConfirmModalOpen(false)}
              disabled={appIdToConfirm ? trackerSaving[appIdToConfirm] : false}
            >
              Cancel
            </Button>
            <Button
              style={{
                background: theme.accent,
                color: theme.accentForeground,
              }}
              onClick={handleSaveTracker}
              disabled={appIdToConfirm ? trackerSaving[appIdToConfirm] : false}
            >
              {appIdToConfirm && trackerSaving[appIdToConfirm] ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Confirm & Save"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={sendClientModalOpen}
        onOpenChange={(open) => {
          if (!sendingToClient) {
            setSendClientModalOpen(open);
            if (!open) setCcEmails("");
          }
        }}
      >
        <DialogContent className="w-[95vw] sm:max-w-[800px] lg:max-w-[1100px] p-0 overflow-hidden max-h-[90vh] flex flex-col" style={{ borderRadius: '12px' }}>
          <div className="p-6 overflow-y-auto flex-1">
            <DialogHeader className="mb-4">
              <DialogTitle className="flex items-center gap-2 text-xl" style={{ color: theme.textPrimary }}>
                <Send className="w-5 h-5" style={{ color: theme.accent }} />
                {activeTab === "accepted" ? "Resend Trackers" : "Send Trackers"}
              </DialogTitle>
              <DialogDescription className="text-sm pt-1">
                You are about to {activeTab === "accepted" ? "resend" : "send"} {selectedApps.size} candidate profile(s) directly to the client. You can preview and edit the email before sending.
              </DialogDescription>
            </DialogHeader>

            {activeTab === "accepted" && (
              <div
                className="mb-5 text-sm p-3 rounded-lg border flex items-start gap-2.5"
                style={{
                  background: theme.infoSoft || '#eff6ff',
                  borderColor: `${theme.info || '#3b82f6'}30`,
                  color: theme.textSecondary,
                }}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.info || '#3b82f6' }} />
                <div className="leading-relaxed">
                  <strong style={{ color: theme.info || '#3b82f6' }} className="font-semibold">Restriction Bypassed: </strong>
                  This action manually resends profiles, overriding the 3-month duplicate rule.
                </div>
              </div>
            )}

            <div className="flex flex-col lg:grid lg:grid-cols-5 gap-6 h-full">
              {/* Form Controls - Left Side */}
              <div className="lg:col-span-2 space-y-5">
                {/* Email Subject */}
                <div>
                  <label className="text-sm font-semibold mb-1.5 block" style={{ color: theme.textPrimary }}>
                    Email Subject
                  </label>
                  <Input
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="h-10 text-sm shadow-sm"
                    disabled={sendingToClient}
                  />
                </div>

                {/* Introduction Message */}
                <div>
                  <label className="text-sm font-semibold mb-1.5 block" style={{ color: theme.textPrimary }}>
                    Introduction Message
                  </label>
                  <textarea
                    className="w-full min-h-[120px] p-3 rounded-md border text-sm shadow-sm focus:outline-none focus:ring-1"
                    style={{ borderColor: theme.border, background: theme.background, color: theme.textPrimary }}
                    value={emailMessage}
                    onChange={(e) => setEmailMessage(e.target.value)}
                    disabled={sendingToClient}
                  />
                </div>

                {/* CC Emails */}
                <div>
                  <label className="text-sm font-semibold mb-2 block" style={{ color: theme.textPrimary }}>
                    CC Emails <span className="text-muted-foreground font-normal">(Optional)</span>
                  </label>
                  <Input
                    placeholder="e.g. manager@company.com, hr@company.com"
                    value={ccEmails}
                    onChange={(e) => setCcEmails(e.target.value)}
                    className="h-10 text-sm shadow-sm"
                    disabled={sendingToClient}
                  />
                </div>

                {/* Candidates (Compact Badges) */}
                <div>
                  <label className="text-sm font-semibold mb-2 block" style={{ color: theme.textPrimary }}>
                    Selected Candidates ({selectedApps.size})
                  </label>
                  <div 
                    className="flex flex-wrap gap-1.5 max-h-[100px] overflow-y-auto p-2.5 rounded-lg border shadow-inner"
                    style={{ background: 'rgba(0,0,0,0.02)', borderColor: theme.border }}
                  >
                    {data?.applications
                      .filter((app) => selectedApps.has(app.id))
                      .map((app) => (
                        <Badge 
                          key={app.id} 
                          variant="secondary" 
                          className="text-xs font-medium px-2 py-1 flex items-center gap-1.5"
                          style={{ background: theme.surface, border: `1px solid ${theme.border}` }}
                        >
                          <CheckCircle2 className="w-3 h-3 text-green-500" />
                          {app.candidate_name}
                        </Badge>
                      ))}
                  </div>
                </div>
              </div>

              {/* Email Preview HTML - Right Side */}
              <div className="lg:col-span-3 flex flex-col min-h-[350px]">
                <label className="text-sm font-semibold mb-1.5 block" style={{ color: theme.textPrimary }}>
                  Live Email Preview
                </label>
                <div className="border rounded-md overflow-hidden bg-white shadow-sm flex-1" style={{ borderColor: theme.border }}>
                  <iframe 
                    srcDoc={emailHtml} 
                    title="Email Preview" 
                    className="w-full h-full border-none" 
                  />
                </div>
              </div>
            </div>
          </div>

          <div 
            className="px-6 py-4 border-t flex flex-col sm:flex-row items-center justify-between gap-4"
            style={{ background: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div className="flex items-start sm:items-center gap-2 text-xs" style={{ color: theme.warning }}>
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span className="leading-tight">Please double-check tracker details before sending.</span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <Button 
                variant="outline" 
                onClick={() => { setSendClientModalOpen(false); setCcEmails(""); }} 
                className="w-full sm:w-auto shadow-sm"
                disabled={sendingToClient}
              >
                Cancel
              </Button>
              <Button 
                onClick={handleSendToClient} 
                disabled={sendingToClient} 
                className="w-full sm:w-auto shadow-sm"
                style={{ background: theme.accent, color: theme.accentForeground }}
              >
                {sendingToClient ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Confirm & {activeTab === "accepted" ? "Resend" : "Send"}
                  </>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Client Reminder Confirmation Modal ─────────────────── */}
      <Dialog
        open={reminderModalOpen}
        onOpenChange={(open) =>
          !sendingReminder && setReminderModalOpen(open)
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Client Reminder</DialogTitle>
            <DialogDescription className="text-base pt-2">
              <span
                className="font-semibold block mb-2"
                style={{ color: theme.textPrimary }}
              >
                Send a follow-up reminder for:
              </span>
              <ul
                className="list-disc pl-5 mb-4 max-h-40 overflow-y-auto space-y-1 text-sm"
                style={{ color: theme.textSecondary }}
              >
                {data?.applications
                  .filter((app) => selectedApps.has(app.id))
                  .map((app) => (
                    <li key={app.id}>{app.candidate_name}</li>
                  ))}
              </ul>
              <div
                className="p-3 rounded-lg text-sm"
                style={{
                  background: theme.infoSoft,
                  border: `1px solid ${theme.info}50`,
                  color: theme.textPrimary,
                }}
              >
                <strong style={{ color: theme.info }}>Info:</strong>{" "}
                A reminder email with candidate resumes will be sent to the
                assigned client team member (or fallback to the main client
                contact).
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button
              variant="outline"
              onClick={() => setReminderModalOpen(false)}
              disabled={sendingReminder}
            >
              Cancel
            </Button>
            <Button
              style={{
                background: theme.accent,
                color: theme.accentForeground,
              }}
              onClick={handleClientReminder}
              disabled={sendingReminder}
            >
              {sendingReminder ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                "Send Reminder"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pastJobsModalOpen} onOpenChange={setPastJobsModalOpen}>
        <DialogContent className="sm:max-w-[800px] md:max-w-[950px] w-[95vw] max-h-[85vh] overflow-y-auto">
          <DialogHeader className="pb-2 border-b" style={{ borderColor: theme.border }}>
            <DialogTitle className="text-xl font-bold" style={{ color: theme.textPrimary }}>
              Past Applications
              {pastJobsCandidateName && <span style={{ color: theme.accent }}> • {pastJobsCandidateName}</span>}
            </DialogTitle>
            <DialogDescription className="text-sm" style={{ color: theme.textMuted }}>
              History of previous applications and their statuses for this candidate.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            {pastJobsLoading ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: theme.accent }} />
                <span className="text-sm font-medium" style={{ color: theme.textMuted }}>Fetching past records...</span>
              </div>
            ) : pastJobsData.length > 0 ? (
              <div className="flex flex-col gap-5">
                {pastJobsData.map((job, idx) => (
                  <Card key={idx} style={{ background: theme.surface, borderColor: theme.border }} className="overflow-hidden shadow-sm hover:shadow-md transition-all duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 border-b" style={{ borderColor: theme.border, background: theme.surfaceMuted }}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h4 className="font-bold text-lg tracking-tight" style={{ color: theme.textPrimary }}>{job.job_title}</h4>
                          {job.status && (
                            <Badge className="capitalize text-[11px] px-2.5 py-0.5 font-bold" style={{ background: theme.accentSoft, color: theme.accent, border: 0 }}>
                              {job.status}
                            </Badge>
                          )}
                          {job.stage && (
                            <Badge variant="outline" className="capitalize text-[11px] px-2.5 py-0.5 font-bold shadow-sm">
                              {job.stage}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 mt-1.5 flex-wrap">
                          <span className="text-sm font-semibold flex items-center gap-1.5" style={{ color: theme.textSecondary }}>
                            <Building className="size-3.5" /> {job.company_name}
                          </span>
                          <span className="text-muted-foreground hidden sm:inline opacity-50">•</span>
                          <span className="text-xs font-medium flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <Calendar className="size-3.5" /> Applied: {new Date(job.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <CardContent className="p-6">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <User className="size-3" /> Recruiter
                          </span>
                          <div className="font-medium text-sm" style={{ color: theme.textPrimary }}>{job.recruiter_name || "N/A"}</div>
                        </div>
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <User className="size-3" /> Manager
                          </span>
                          <div className="font-medium text-sm" style={{ color: theme.textPrimary }}>{job.manager_name || "N/A"}</div>
                        </div>
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <Briefcase className="size-3" /> Email
                          </span>
                          <div className="font-medium text-sm truncate" style={{ color: theme.textPrimary }}>
                            {job.email || "N/A"}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <CheckCircle2 className="size-3" /> Manager Review
                          </span>
                          <div>
                            <Badge 
                              className="capitalize text-[11px] font-bold px-2.5 py-0.5 shadow-sm"
                              style={{
                                color: job.manager_review_status === 'pending' ? theme.warning : 
                                       job.manager_review_status === 'accepted' ? theme.success : 
                                       job.manager_review_status === 'resubmit' ? theme.info : theme.destructive,
                                background: job.manager_review_status === 'pending' ? theme.warningSoft : 
                                            job.manager_review_status === 'accepted' ? theme.successSoft : 
                                            job.manager_review_status === 'resubmit' ? theme.infoSoft : theme.destructiveSoft,
                                border: 0,
                              }}
                            >
                              {job.manager_review_status || "Pending"}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      {job.manager_review_notes && (
                        <div className="mt-6 p-4 rounded-xl shadow-sm" style={{ background: theme.background, border: `1px solid ${theme.border}`, borderLeft: `4px solid ${theme.accent}` }}>
                          <span className="text-[10px] font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5" style={{ color: theme.textMuted }}>
                            <MessageSquare className="size-3" /> Review Notes
                          </span>
                          <p className="text-sm font-medium leading-relaxed" style={{ color: theme.textSecondary }}>"{job.manager_review_notes}"</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="size-12 rounded-full mb-4 flex items-center justify-center" style={{ background: theme.surfaceMuted }}>
                  <FileText className="size-6" style={{ color: theme.textMuted }} />
                </div>
                <h3 className="text-lg font-semibold" style={{ color: theme.textPrimary }}>No Past Applications</h3>
                <p className="text-sm mt-1 max-w-sm" style={{ color: theme.textMuted }}>
                  This candidate has not applied to any other positions within the system.
                </p>
              </div>
            )}
          </div>
          <DialogFooter className="mt-4 pt-4 border-t" style={{ borderColor: theme.border }}>
            <Button variant="outline" className="w-full sm:w-auto font-semibold" onClick={() => setPastJobsModalOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={bulkRejectModalOpen} onOpenChange={(open) => {
        setBulkRejectModalOpen(open);
        if (!open) setBulkRejectNotes("");
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Candidates</DialogTitle>
            <DialogDescription>
              You are about to reject {selectedApps.size} selected {selectedApps.size === 1 ? 'candidate' : 'candidates'}. 
              An email will be sent to their respective recruiters.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <label className="text-sm font-medium mb-1.5 block" style={{ color: theme.textSecondary }}>
              Rejection Notes (Optional)
            </label>
            <textarea
              className="w-full min-h-[100px] p-3 rounded-md border text-sm focus:outline-none focus:ring-1"
              style={{ borderColor: theme.border, background: theme.background, color: theme.textPrimary }}
              placeholder="e.g. Rejected due to mismatch in requirements."
              value={bulkRejectNotes}
              onChange={(e) => setBulkRejectNotes(e.target.value)}
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setBulkRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleBulkReject} 
              disabled={bulkRejecting}
              style={{ background: theme.destructive, color: '#fff', border: 'none' }}
            >
              {bulkRejecting ? <Loader2 className="size-4 animate-spin mr-2" /> : null}
              Reject Candidates
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ApprovalDetailPage;
