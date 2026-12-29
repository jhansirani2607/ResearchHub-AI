from pydantic import BaseModel, Field


class ActivityPoint(BaseModel):
    label: str
    date: str
    count: int
    uploads: int = 0
    analyses: int = 0
    questions: int = 0
    comparisons: int = 0
    saved: int = 0
    other: int = 0


class ActivityBreakdown(BaseModel):
    uploads: int = 0
    analyses: int = 0
    questions: int = 0
    comparisons: int = 0
    saved: int = 0
    other: int = 0


class DashboardStatsResponse(BaseModel):
    total_uploaded_papers: int
    total_analyzed_papers: int
    saved_insights_count: int
    total_activities_count: int


class DashboardActivityChartResponse(BaseModel):
    days: int
    activity_series: list[ActivityPoint] = Field(default_factory=list)
    activity_breakdown: ActivityBreakdown = Field(default_factory=ActivityBreakdown)


class RecentPaperItem(BaseModel):
    id: str
    title: str
    file_name: str
    status: str
    uploaded_at: str


class RecentActivityItem(BaseModel):
    id: str
    action: str
    activity_type: str
    title: str
    timestamp: str
    target_path: str | None = None


class DashboardOverviewResponse(BaseModel):
    total_uploaded_papers: int
    total_analyzed_papers: int
    saved_insights_count: int
    total_activities_count: int
    days: int = 7
    activity_series: list[ActivityPoint] = Field(default_factory=list)
    activity_breakdown: ActivityBreakdown = Field(default_factory=ActivityBreakdown)
    recent_papers: list[RecentPaperItem] = Field(default_factory=list)
    recent_activities: list[RecentActivityItem] = Field(default_factory=list)
