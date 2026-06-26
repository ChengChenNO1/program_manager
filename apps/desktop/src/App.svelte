<script lang="ts">
  import {
    loginUser,
    logoutUser,
    registerUser,
    restoreSession,
    type Session
  } from './lib/auth';
  import { defaultMailerSettings } from './lib/mailer';
  import {
    archiveProject,
    createProject,
    listProjects,
    restoreProject,
    softDeleteProject,
    toggleProjectFavorite,
    type Project,
    type ProjectVisibility
  } from './lib/projects';
  import {
    addChecklistItem,
    addTaskDependency,
    createTask,
    listDependencyRisks,
    listTasks,
    listUpcomingTasks,
    toggleChecklistItem,
    updateTaskStatus,
    type DependencyRisk,
    type Task,
    type TaskPriority,
    type TaskStatus
  } from './lib/tasks';

  const browserStorage = window.localStorage;

  let mode: 'register' | 'login' = 'register';
  let email = '';
  let password = '';
  let displayName = '';
  let error = '';
  let session: Session | null = restoreSession(browserStorage);
  let projectName = '';
  let projectDescription = '';
  let projectVisibility: ProjectVisibility = 'private';
  let projectSearch = '';
  let includeArchived = false;
  let projectError = '';
  let projects: Project[] = session ? loadProjects(session) : [];
  let selectedProjectId = projects[0]?.id ?? '';
  let taskTitle = '';
  let taskDescription = '';
  let taskStartAt = toDateTimeInputValue(new Date());
  let taskDueAt = toDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000));
  let taskLocation = '';
  let taskPriority: TaskPriority = '中';
  let taskError = '';
  let tasks: Task[] = selectedProjectId ? listTasks(browserStorage, { projectId: selectedProjectId }) : [];
  let upcomingTasks: Task[] = session
    ? listUpcomingTasks(browserStorage, { now: new Date(), hours: 24 })
    : [];
  let selectedTaskId = '';
  let activeTask: Task | null = null;
  let checklistContent = '';
  let checklistError = '';
  let dependencyRisks: DependencyRisk[] = selectedProjectId
    ? listDependencyRisks(browserStorage, { projectId: selectedProjectId })
    : [];

  async function submitAuth() {
    error = '';

    try {
      session =
        mode === 'register'
          ? await registerUser(browserStorage, { email, password, displayName })
          : await loginUser(browserStorage, { email, password });
      projects = loadProjects(session);
      selectedProjectId = projects[0]?.id ?? '';
      refreshTasks();
      password = '';
    } catch (cause) {
      error = cause instanceof Error ? cause.message : '操作失败';
    }
  }

  function signOut() {
    logoutUser(browserStorage);
    session = null;
    projects = [];
    selectedProjectId = '';
    tasks = [];
    upcomingTasks = [];
    selectedTaskId = '';
    activeTask = null;
    dependencyRisks = [];
  }

  function loadProjects(currentSession: Session): Project[] {
    return listProjects(browserStorage, {
      ownerId: currentSession.userId,
      query: projectSearch,
      includeArchived
    });
  }

  function refreshProjects() {
    if (session) {
      projects = loadProjects(session);
      if (selectedProjectId && !projects.some((project) => project.id === selectedProjectId)) {
        selectedProjectId = projects[0]?.id ?? '';
      }
      refreshTasks();
    }
  }

  function submitProject() {
    if (!session) {
      return;
    }

    projectError = '';
    try {
      createProject(browserStorage, {
        ownerId: session.userId,
        name: projectName,
        description: projectDescription,
        visibility: projectVisibility
      });
      projectName = '';
      projectDescription = '';
      projectVisibility = 'private';
      refreshProjects();
      selectedProjectId = projects[0]?.id ?? '';
      refreshTasks();
    } catch (cause) {
      projectError = cause instanceof Error ? cause.message : '项目保存失败';
    }
  }

  function toggleFavorite(project: Project) {
    toggleProjectFavorite(browserStorage, project.id, !project.favorite);
    refreshProjects();
  }

  function archive(project: Project) {
    archiveProject(browserStorage, project.id);
    refreshProjects();
  }

  function restore(project: Project) {
    restoreProject(browserStorage, project.id);
    refreshProjects();
  }

  function remove(project: Project) {
    softDeleteProject(browserStorage, project.id);
    refreshProjects();
  }

  function refreshTasks() {
    tasks = selectedProjectId ? listTasks(browserStorage, { projectId: selectedProjectId }) : [];
    upcomingTasks = session
      ? listUpcomingTasks(browserStorage, { now: new Date(), hours: 24 })
      : [];
    dependencyRisks = selectedProjectId
      ? listDependencyRisks(browserStorage, { projectId: selectedProjectId })
      : [];
    if (selectedTaskId && !tasks.some((task) => task.id === selectedTaskId)) {
      selectedTaskId = '';
      activeTask = null;
    } else {
      activeTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
    }
  }

  function selectProject(projectId: string) {
    selectedProjectId = projectId;
    selectedTaskId = '';
    activeTask = null;
    refreshTasks();
  }

  function submitTask() {
    if (!session || !selectedProjectId) {
      return;
    }

    taskError = '';
    try {
      createTask(browserStorage, {
        projectId: selectedProjectId,
        title: taskTitle,
        description: taskDescription,
        startAt: taskStartAt,
        dueAt: taskDueAt,
        location: taskLocation,
        ownerId: session.userId,
        priority: taskPriority
      });
      taskTitle = '';
      taskDescription = '';
      taskLocation = '';
      taskPriority = '中';
      refreshTasks();
      selectedTaskId = tasks[0]?.id ?? '';
    } catch (cause) {
      taskError = cause instanceof Error ? cause.message : '任务保存失败';
    }
  }

  function advanceTask(task: Task) {
    const next = nextTaskState(task);
    updateTaskStatus(browserStorage, task.id, next);
    refreshTasks();
  }

  function selectedTask(): Task | null {
    return activeTask;
  }

  function selectTask(task: Task) {
    selectedTaskId = task.id;
    activeTask = task;
    checklistError = '';
  }

  function submitChecklistItem() {
    const task = selectedTask();
    if (!session || !task) {
      return;
    }

    checklistError = '';
    try {
      addChecklistItem(browserStorage, task.id, {
        content: checklistContent,
        userId: session.userId
      });
      checklistContent = '';
      refreshTasks();
    } catch (cause) {
      checklistError = cause instanceof Error ? cause.message : '检查项保存失败';
    }
  }

  function toggleChecklist(task: Task, checklistItemId: string, done: boolean) {
    if (!session) {
      return;
    }

    toggleChecklistItem(browserStorage, task.id, checklistItemId, {
      done,
      userId: session.userId
    });
    refreshTasks();
  }

  function linkToPreviousTask(task: Task) {
    const index = tasks.findIndex((candidate) => candidate.id === task.id);
    if (index <= 0) {
      return;
    }

    addTaskDependency(browserStorage, task.id, tasks[index - 1].id);
    refreshTasks();
  }

  function currentProjectName(): string {
    return projects.find((project) => project.id === selectedProjectId)?.name ?? '未选择项目';
  }

  function nextTaskState(task: Task): { status: TaskStatus; progress: number } {
    if (task.status === '已完成') {
      return { status: '进行中', progress: 50 };
    }

    return { status: '已完成', progress: 100 };
  }

  function formatDateTime(value: string): string {
    return new Date(value).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function toDateTimeInputValue(date: Date): string {
    const offsetMs = date.getTimezoneOffset() * 60 * 1000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
  }
</script>

<main class="app-shell">
  <aside class="sidebar">
    <div>
      <p class="section-label">MVP 桌面端</p>
      <h1>时间轴项目管理</h1>
    </div>

    <nav aria-label="主要模块">
      <a class="active" href="/">账号</a>
      <a href="/">项目</a>
      <a href="/">时间轴</a>
      <a href="/">通知</a>
    </nav>
  </aside>

  <section class="workspace">
    <header class="topbar">
      <div>
        <p class="section-label">阶段 1</p>
        <h2>基础工程与账号</h2>
      </div>
      {#if session}
        <button type="button" on:click={signOut}>退出登录</button>
      {/if}
    </header>

    <div class="grid">
      <section class="panel auth-panel">
        {#if session}
          <p class="section-label">当前会话</p>
          <h3>{session.displayName}</h3>
          <p>{session.email}</p>
          <p class="muted">会话已保存在本地，后续将迁移到 Tauri + SQLite 命令层。</p>
        {:else}
          <div class="segmented" aria-label="账号操作">
            <button class:active={mode === 'register'} type="button" on:click={() => (mode = 'register')}>
              注册
            </button>
            <button class:active={mode === 'login'} type="button" on:click={() => (mode = 'login')}>
              登录
            </button>
          </div>

          <form on:submit|preventDefault={submitAuth}>
            <label>
              邮箱
              <input bind:value={email} autocomplete="email" type="email" />
            </label>

            {#if mode === 'register'}
              <label>
                昵称
                <input bind:value={displayName} autocomplete="name" />
              </label>
            {/if}

            <label>
              密码
              <input bind:value={password} autocomplete="current-password" type="password" />
            </label>

            {#if error}
              <p class="error">{error}</p>
            {/if}

            <button class="primary" type="submit">
              {mode === 'register' ? '创建账号' : '登录'}
            </button>
          </form>
        {/if}
      </section>

      <section class="panel status-panel">
        <p class="section-label">能力骨架</p>
        <h3>邮件邀请配置</h3>
        <dl>
          <div>
            <dt>提供商</dt>
            <dd>{defaultMailerSettings.provider}</dd>
          </div>
          <div>
            <dt>端口</dt>
            <dd>{defaultMailerSettings.port}</dd>
          </div>
          <div>
            <dt>状态</dt>
            <dd>{defaultMailerSettings.configured ? '已配置' : '待配置'}</dd>
          </div>
        </dl>
      </section>
    </div>

    {#if session}
      <section class="project-area">
        <section class="panel">
          <p class="section-label">项目</p>
          <h3>创建项目</h3>
          <form on:submit|preventDefault={submitProject}>
            <label>
              项目名称
              <input bind:value={projectName} placeholder="例如：桌面端 MVP" />
            </label>
            <label>
              描述
              <input bind:value={projectDescription} placeholder="项目目标或当前阶段" />
            </label>
            <label>
              可见性
              <select bind:value={projectVisibility}>
                <option value="private">私有项目</option>
                <option value="open">开放协作</option>
              </select>
            </label>

            {#if projectError}
              <p class="error">{projectError}</p>
            {/if}

            <button class="primary" type="submit">创建项目</button>
          </form>
        </section>

        <section class="panel project-list-panel">
          <div class="list-heading">
            <div>
              <p class="section-label">项目列表</p>
              <h3>本地项目</h3>
            </div>
            <label class="inline-control">
              <input bind:checked={includeArchived} on:change={refreshProjects} type="checkbox" />
              显示归档
            </label>
          </div>

          <label>
            搜索
            <input
              bind:value={projectSearch}
              on:input={refreshProjects}
              placeholder="按名称或描述搜索"
            />
          </label>

          {#if projects.length === 0}
            <p class="empty-state">还没有匹配项目。创建一个项目后，它会出现在这里。</p>
          {:else}
            <div class="project-list">
              {#each projects as project (project.id)}
                <article class:archived={project.archivedAt !== null} class:selected={project.id === selectedProjectId}>
                  <div>
                    <p class="project-meta">
                      {project.visibility === 'open' ? '开放协作' : '私有项目'}
                      {project.archivedAt ? ' / 已归档' : ''}
                    </p>
                    <h4>{project.favorite ? '★ ' : ''}{project.name}</h4>
                    <p>{project.description || '暂无描述'}</p>
                    <p class="status-line">默认状态：{project.statuses.join('、')}</p>
                  </div>
                  <div class="project-actions">
                    <button type="button" on:click={() => selectProject(project.id)}>选择</button>
                    <button type="button" on:click={() => toggleFavorite(project)}>
                      {project.favorite ? '取消收藏' : '收藏'}
                    </button>
                    {#if project.archivedAt}
                      <button type="button" on:click={() => restore(project)}>恢复</button>
                    {:else}
                      <button type="button" on:click={() => archive(project)}>归档</button>
                    {/if}
                    <button class="danger" type="button" on:click={() => remove(project)}>删除</button>
                  </div>
                </article>
              {/each}
            </div>
          {/if}
        </section>
      </section>

      <section class="task-area">
        <section class="panel">
          <p class="section-label">任务</p>
          <h3>为 {currentProjectName()} 创建任务</h3>
          {#if selectedProjectId}
            <form on:submit|preventDefault={submitTask}>
              <label>
                任务标题
                <input bind:value={taskTitle} placeholder="例如：设计时间轴浮岛" />
              </label>
              <label>
                任务描述
                <input bind:value={taskDescription} placeholder="补充执行说明" />
              </label>
              <div class="form-row">
                <label>
                  开始时间
                  <input bind:value={taskStartAt} type="datetime-local" />
                </label>
                <label>
                  截止时间
                  <input bind:value={taskDueAt} type="datetime-local" />
                </label>
              </div>
              <div class="form-row">
                <label>
                  地点
                  <input bind:value={taskLocation} placeholder="远程 / 会议室" />
                </label>
                <label>
                  优先级
                  <select bind:value={taskPriority}>
                    <option value="低">低</option>
                    <option value="中">中</option>
                    <option value="高">高</option>
                  </select>
                </label>
              </div>

              {#if taskError}
                <p class="error">{taskError}</p>
              {/if}

              <button class="primary" type="submit">创建任务</button>
            </form>
          {:else}
            <p class="empty-state">先创建或选择一个项目，再添加任务。</p>
          {/if}
        </section>

        <section class="panel task-list-panel">
          <p class="section-label">时间轴数据</p>
          <h3>{currentProjectName()} 的任务</h3>
          {#if tasks.length === 0}
            <p class="empty-state">当前项目还没有任务。</p>
          {:else}
            <div class="task-list">
              {#each tasks as task (task.id)}
                <article>
                  <div>
                    <p class="project-meta">
                      {task.priority}优先级 / {task.status} / {task.progress}%
                    </p>
                    <h4>{task.title}</h4>
                    <p>{task.description || '暂无描述'}</p>
                    <p class="status-line">
                      {formatDateTime(task.startAt)} - {formatDateTime(task.dueAt)}
                      {task.location ? ` / ${task.location}` : ''}
                    </p>
                  </div>
                  <div class="progress-rail" aria-label="任务进度">
                    <span style={`width: ${task.progress}%`}></span>
                  </div>
                  <div class="task-actions">
                    <button type="button" on:click={() => selectTask(task)}>检查清单</button>
                    <button type="button" on:click={() => linkToPreviousTask(task)}>依赖上一项</button>
                    <button type="button" on:click={() => advanceTask(task)}>
                      {task.status === '已完成' ? '标记进行中' : '标记完成'}
                    </button>
                  </div>
                </article>
              {/each}
            </div>
          {/if}
        </section>
      </section>

      {#if activeTask}
        <section class="panel checklist-panel">
          <p class="section-label">检查清单</p>
          <h3>{activeTask.title}</h3>
          <form on:submit|preventDefault={submitChecklistItem}>
            <label>
              新检查项
              <input bind:value={checklistContent} placeholder="例如：确认负责人和截止时间" />
            </label>
            {#if checklistError}
              <p class="error">{checklistError}</p>
            {/if}
            <button class="primary" type="submit">添加检查项</button>
          </form>

          {#if activeTask.checklist.length === 0}
            <p class="empty-state">这个任务还没有检查项。</p>
          {:else}
            <div class="checklist">
              {#each activeTask.checklist as item (item.id)}
                <label class="checklist-row">
                  <input
                    checked={item.done}
                    type="checkbox"
                    on:change={(event) => {
                      const task = selectedTask();
                      if (task) {
                        toggleChecklist(task, item.id, event.currentTarget.checked);
                      }
                    }}
                  />
                  <span class:done={item.done}>{item.content}</span>
                </label>
              {/each}
            </div>
          {/if}
        </section>
      {/if}

      <section class="panel dependency-panel">
        <p class="section-label">依赖风险</p>
        <h3>排期提示</h3>
        {#if dependencyRisks.length === 0}
          <p class="empty-state">当前项目没有检测到依赖延期风险。</p>
        {:else}
          <div class="risk-list">
            {#each dependencyRisks as risk}
              <article>
                <strong>{risk.taskTitle}</strong>
                <span>{risk.message}</span>
              </article>
            {/each}
          </div>
        {/if}
      </section>

      <section class="panel upcoming-panel">
        <p class="section-label">最近 24 小时</p>
        <h3>待处理任务</h3>
        {#if upcomingTasks.length === 0}
          <p class="empty-state">最近 24 小时内没有待处理任务。</p>
        {:else}
          <div class="upcoming-list">
            {#each upcomingTasks as task (task.id)}
              <article>
                <strong>{task.title}</strong>
                <span>{formatDateTime(task.startAt)} / {task.status}</span>
              </article>
            {/each}
          </div>
        {/if}
      </section>
    {/if}

    <section class="roadmap" aria-label="下一阶段模块">
      <article>
        <span>02</span>
        <h3>项目与成员</h3>
        <p>项目 CRUD、开放协作开关、邮箱邀请和角色权限。</p>
      </article>
      <article>
        <span>03</span>
        <h3>任务与时间轴</h3>
        <p>任务浮岛、四级缩放、拖拽更新和并行错层。</p>
      </article>
      <article>
        <span>04</span>
        <h3>统计与通知</h3>
        <p>进度统计、最近 24 小时任务和应用内通知中心。</p>
      </article>
    </section>
  </section>
</main>
