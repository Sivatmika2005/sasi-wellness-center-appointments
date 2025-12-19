document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('appointmentForm');
    const recordsContainer = document.getElementById('records');
    const completedRecordsContainer = document.getElementById('completedRecords');
    const dateInput = document.getElementById('date');
    const filterDateInput = document.getElementById('filterDate');
    const clearFilterBtn = document.getElementById('clearFilter');
    const filterStatusSelect = document.getElementById('filterStatus');
    const selectAllCompletedCheckbox = document.getElementById('selectAllCompleted');
    const deleteSelectedCompletedBtn = document.getElementById('deleteSelectedCompleted');
    const exportBtn = document.getElementById('exportAppointments');

    const prevMonthBtn = document.getElementById('prevMonth');
    const nextMonthBtn = document.getElementById('nextMonth');
    const currentMonthLabel = document.getElementById('currentMonth');
    const calendarGrid = document.getElementById('calendarGrid');

    let appointments = [];
    let isOfflineMode = false;

    const today = new Date();
    let currentMonth = today.getMonth();
    let currentYear = today.getFullYear();
    let selectedDate = '';
    let filterDate = '';
    let statusFilter = 'all';
    let editingId = null;
    let selectedCompletedIds = new Set();

    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();

            const company = document.getElementById('company').value.trim();
            const location = document.getElementById('location').value.trim();
            const date = document.getElementById('date').value;
            const fromTime = document.getElementById('fromTime').value;
            const toTime = document.getElementById('toTime').value;
            const purpose = document.getElementById('purpose').value.trim();
            const contact = document.getElementById('contact').value.trim();
            const notes = (document.getElementById('notes')?.value || '').trim();

            if (!company || !location || !date || !fromTime || !toTime || !purpose || !contact) {
                alert('Please fill all fields.');
                return;
            }

            const existing = editingId
                ? appointments.find(a => a.id === editingId)
                : null;
            const status = existing && (existing.status === 'completed' || existing.status === 'pending')
                ? existing.status
                : 'pending';

            const appointment = { company, location, date, fromTime, toTime, purpose, contact, notes, status };

            const url = editingId ? `/api/appointments/${editingId}` : '/api/appointments';
            const method = editingId ? 'PUT' : 'POST';

            fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(appointment)
            })
                .then(res => {
                    if (!res.ok) throw new Error('Failed to save appointment');
                    return res.json();
                })
                .then(saved => {
                    filterDate = saved.date;
                    selectedDate = saved.date;
                    if (filterDateInput) {
                        filterDateInput.value = saved.date;
                    }
                    editingId = null;
                    form.reset();
                    document.getElementById('date').value = '';
                    return loadFromServer();
                })
                .catch(() => {
                    // Fallback to localStorage when backend is unavailable
                    if (editingId) {
                        const index = appointments.findIndex(a => a.id === editingId);
                        if (index !== -1) {
                            appointments[index] = { ...appointment, id: editingId };
                        }
                    } else {
                        appointment.id = Date.now().toString();
                        appointments.push(appointment);
                    }
                    
                    localStorage.setItem('appointments', JSON.stringify(appointments));
                    isOfflineMode = true;
                    
                    filterDate = appointment.date;
                    selectedDate = appointment.date;
                    if (filterDateInput) {
                        filterDateInput.value = appointment.date;
                    }
                    editingId = null;
                    form.reset();
                    document.getElementById('date').value = '';
                    
                    renderRecords();
                    renderCompletedRecords();
                    renderCalendar();
                });
        });
    }

    if (prevMonthBtn) {
        prevMonthBtn.addEventListener('click', () => {
            currentMonth--;
            if (currentMonth < 0) {
                currentMonth = 11;
                currentYear--;
            }
            renderCalendar();
        });
    }

    if (filterDateInput) {
        filterDateInput.addEventListener('change', () => {
            filterDate = filterDateInput.value || '';
            selectedDate = filterDate;
            renderRecords();
            renderCalendar();
        });
    }

    if (filterStatusSelect) {
        filterStatusSelect.addEventListener('change', () => {
            statusFilter = filterStatusSelect.value || 'all';
            renderRecords();
        });
    }

    if (clearFilterBtn) {
        clearFilterBtn.addEventListener('click', () => {
            filterDate = '';
            selectedDate = '';
            if (filterDateInput) {
                filterDateInput.value = '';
            }
            renderRecords();
            renderCalendar();
        });
    }

    if (selectAllCompletedCheckbox) {
        selectAllCompletedCheckbox.addEventListener('change', () => {
            const check = selectAllCompletedCheckbox.checked;
            selectedCompletedIds.clear();
            if (check) {
                appointments.forEach(a => {
                    if ((a.status || 'pending') === 'completed') {
                        selectedCompletedIds.add(a.id);
                    }
                });
            }
            renderCompletedRecords();
        });
    }

    if (deleteSelectedCompletedBtn) {
        deleteSelectedCompletedBtn.addEventListener('click', () => {
            if (!selectedCompletedIds.size) {
                alert('No completed appointments selected.');
                return;
            }
            if (!confirm('Delete all selected completed appointments?')) return;

            const ids = Array.from(selectedCompletedIds);
            
            if (isOfflineMode) {
                // Delete from localStorage
                appointments = appointments.filter(a => !selectedCompletedIds.has(a.id));
                localStorage.setItem('appointments', JSON.stringify(appointments));
                selectedCompletedIds.clear();
                if (selectAllCompletedCheckbox) selectAllCompletedCheckbox.checked = false;
                renderRecords();
                renderCompletedRecords();
                renderCalendar();
            } else {
                // Try backend first
                const deletions = ids.map(id => fetch(`/api/appointments/${id}`, { method: 'DELETE' }));

                Promise.all(deletions)
                    .then(() => {
                        selectedCompletedIds.clear();
                        if (selectAllCompletedCheckbox) selectAllCompletedCheckbox.checked = false;
                        return loadFromServer();
                    })
                    .catch(() => {
                        // Fallback to localStorage
                        appointments = appointments.filter(a => !selectedCompletedIds.has(a.id));
                        localStorage.setItem('appointments', JSON.stringify(appointments));
                        selectedCompletedIds.clear();
                        if (selectAllCompletedCheckbox) selectAllCompletedCheckbox.checked = false;
                        renderRecords();
                        renderCompletedRecords();
                        renderCalendar();
                    });
            }
        });
    }

    if (nextMonthBtn) {
        nextMonthBtn.addEventListener('click', () => {
            currentMonth++;
            if (currentMonth > 11) {
                currentMonth = 0;
                currentYear++;
            }
            renderCalendar();
        });
    }

    if (exportBtn) {
        exportBtn.addEventListener('click', exportAppointments);
    }

    function loadFromServer() {
        return fetch('/api/appointments')
            .then(res => {
                if (!res.ok) throw new Error('Failed to load appointments');
                return res.json();
            })
            .then(data => {
                appointments = Array.isArray(data)
                    ? data.map(a => ({
                        ...a,
                        status: a.status === 'completed' ? 'completed' : 'pending'
                    }))
                    : [];
                isOfflineMode = false;
                localStorage.setItem('appointments', JSON.stringify(appointments));
                renderRecords();
                renderCompletedRecords();
                renderCalendar();
            })
            .catch(() => {
                // Fallback to localStorage when backend is unavailable
                const stored = localStorage.getItem('appointments');
                appointments = stored ? JSON.parse(stored) : [];
                isOfflineMode = true;
                renderRecords();
                renderCompletedRecords();
                renderCalendar();
            });
    }

    function toInputDate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function renderRecords() {
        if (!recordsContainer) return;

        recordsContainer.innerHTML = '';

        let filtered = !filterDate
            ? appointments
            : appointments.filter(a => a.date === filterDate);

        if (statusFilter !== 'all') {
            filtered = filtered.filter(a => (a.status || 'pending') === statusFilter);
        }

        if (filtered.length === 0) {
            const empty = document.createElement('p');
            empty.textContent = filterDate
                ? `No records for ${filterDate}.`
                : 'No records yet.';
            recordsContainer.appendChild(empty);
            return;
        }

        filtered.forEach(a => {
            const div = document.createElement('div');
            div.className = 'record';

            const notesLine = a.notes && a.notes.trim()
                ? `<br>Notes: ${a.notes.trim()}`
                : '';

            const status = a.status === 'completed' ? 'completed' : 'pending';

            div.innerHTML = `
                <div class="record-header">
                    <div>
                        <strong>${a.company}</strong> - ${a.location}
                        <span class="status-badge status-${status}">${status === 'completed' ? 'Completed' : 'Pending'}</span>
                    </div>
                    <div class="record-actions">
                        <button type="button" class="record-btn btn-edit" data-id="${a.id}">Edit</button>
                        <button type="button" class="record-btn btn-toggle-status" data-id="${a.id}">${status === 'completed' ? 'Mark Pending' : 'Mark Completed'}</button>
                        <button type="button" class="record-btn btn-delete" data-id="${a.id}">Delete</button>
                    </div>
                </div>
                Date: ${a.date} | Time: ${a.fromTime || ''}${a.toTime ? ' - ' + a.toTime : ''}<br>
                Purpose: ${a.purpose}<br>
                Contact: ${a.contact}
                ${notesLine}
            `;
            recordsContainer.appendChild(div);
        });

        attachRecordActionHandlers();
    }

    function renderCompletedRecords() {
        if (!completedRecordsContainer) return;

        completedRecordsContainer.innerHTML = '';

        const completed = appointments.filter(a => (a.status || 'pending') === 'completed');

        if (completed.length === 0) {
            const p = document.createElement('p');
            p.textContent = 'No completed appointments yet.';
            completedRecordsContainer.appendChild(p);
            return;
        }

        completed.forEach(a => {
            const div = document.createElement('div');
            div.className = 'record';
            const notesLine = a.notes && a.notes.trim()
                ? `<br>Notes: ${a.notes.trim()}`
                : '';

            const checked = selectedCompletedIds.has(a.id) ? 'checked' : '';

            div.innerHTML = `
                <div class="record-header">
                    <div>
                        <input type="checkbox" class="completed-select" data-id="${a.id}" ${checked}>
                        <strong>${a.company}</strong> - ${a.location}
                    </div>
                </div>
                Date: ${a.date} | Time: ${a.fromTime || ''}${a.toTime ? ' - ' + a.toTime : ''}<br>
                Purpose: ${a.purpose}<br>
                Contact: ${a.contact}
                ${notesLine}
            `;
            completedRecordsContainer.appendChild(div);
        });

        attachCompletedSelectionHandlers();
    }

    function attachRecordActionHandlers() {
        if (!recordsContainer) return;

        recordsContainer.querySelectorAll('.btn-edit').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const appt = appointments.find(a => a.id === id);
                if (!appt || !form) return;
                editingId = id;
                document.getElementById('company').value = appt.company;
                document.getElementById('location').value = appt.location;
                document.getElementById('date').value = appt.date;
                document.getElementById('fromTime').value = appt.fromTime;
                document.getElementById('toTime').value = appt.toTime;
                document.getElementById('purpose').value = appt.purpose;
                document.getElementById('contact').value = appt.contact;
                if (document.getElementById('notes')) {
                    document.getElementById('notes').value = appt.notes || '';
                }
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        recordsContainer.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                if (!id) return;
                if (!confirm('Delete this appointment?')) return;
                
                if (isOfflineMode) {
                    // Delete from localStorage
                    appointments = appointments.filter(a => a.id !== id);
                    localStorage.setItem('appointments', JSON.stringify(appointments));
                    if (editingId === id) {
                        editingId = null;
                        if (form) form.reset();
                    }
                    renderRecords();
                    renderCompletedRecords();
                    renderCalendar();
                } else {
                    // Try backend first
                    fetch(`/api/appointments/${id}`, { method: 'DELETE' })
                        .then(res => {
                            if (!res.ok && res.status !== 204) throw new Error('Failed to delete');
                            if (editingId === id) {
                                editingId = null;
                                if (form) form.reset();
                            }
                            return loadFromServer();
                        })
                        .catch(() => {
                            // Fallback to localStorage
                            appointments = appointments.filter(a => a.id !== id);
                            localStorage.setItem('appointments', JSON.stringify(appointments));
                            if (editingId === id) {
                                editingId = null;
                                if (form) form.reset();
                            }
                            renderRecords();
                            renderCompletedRecords();
                            renderCalendar();
                        });
                }
            });
        });

        recordsContainer.querySelectorAll('.btn-toggle-status').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-id');
                const appt = appointments.find(a => a.id === id);
                if (!appt) return;
                const newStatus = appt.status === 'completed' ? 'pending' : 'completed';
                
                if (isOfflineMode) {
                    // Update in localStorage
                    appt.status = newStatus;
                    localStorage.setItem('appointments', JSON.stringify(appointments));
                    renderRecords();
                    renderCompletedRecords();
                    renderCalendar();
                } else {
                    // Try backend first
                    fetch(`/api/appointments/${id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ status: newStatus })
                    })
                        .then(res => {
                            if (!res.ok) throw new Error('Failed to update status');
                            return res.json();
                        })
                        .then(() => {
                            loadFromServer();
                        })
                        .catch(() => {
                            // Fallback to localStorage
                            appt.status = newStatus;
                            localStorage.setItem('appointments', JSON.stringify(appointments));
                            renderRecords();
                            renderCompletedRecords();
                            renderCalendar();
                        });
                }
            });
        });
    }

    function attachCompletedSelectionHandlers() {
        if (!completedRecordsContainer) return;

        completedRecordsContainer.querySelectorAll('.completed-select').forEach(cb => {
            cb.addEventListener('change', () => {
                const id = cb.getAttribute('data-id');
                if (!id) return;
                if (cb.checked) {
                    selectedCompletedIds.add(id);
                } else {
                    selectedCompletedIds.delete(id);
                }

                const completedIds = appointments
                    .filter(a => (a.status || 'pending') === 'completed')
                    .map(a => a.id);
                const allSelected = completedIds.length > 0 &&
                    completedIds.every(idVal => selectedCompletedIds.has(idVal));
                if (selectAllCompletedCheckbox) {
                    selectAllCompletedCheckbox.checked = allSelected;
                }
            });
        });
    }

    function renderCalendar() {
        if (!calendarGrid || !currentMonthLabel) return;

        calendarGrid.innerHTML = '';

        const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
        currentMonthLabel.textContent = `${monthNames[currentMonth]} ${currentYear}`;

        const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
        dayNames.forEach(d => {
            const cell = document.createElement('div');
            cell.className = 'calendar-day header';
            cell.textContent = d;
            calendarGrid.appendChild(cell);
        });

        const firstDay = new Date(currentYear, currentMonth, 1).getDay();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

        for (let i = 0; i < firstDay; i++) {
            const emptyCell = document.createElement('div');
            emptyCell.className = 'calendar-day empty';
            calendarGrid.appendChild(emptyCell);
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const cellDate = new Date(currentYear, currentMonth, day);
            const dateStr = toInputDate(cellDate);

            const cell = document.createElement('div');
            cell.className = 'calendar-day';
            cell.textContent = String(day);

            const hasAppointment = appointments.some(a => a.date === dateStr);
            if (hasAppointment) {
                cell.classList.add('has-appointment');
            }

            if (selectedDate && selectedDate === dateStr) {
                cell.classList.add('selected');
            }

            cell.addEventListener('click', () => {
                if (dateInput) {
                    dateInput.value = dateStr;
                }
                if (filterDateInput) {
                    filterDateInput.value = dateStr;
                }
                filterDate = dateStr;
                selectedDate = dateStr;
                renderRecords();
                renderCalendar();
            });

            calendarGrid.appendChild(cell);
        }
    }

    function exportAppointments() {
        if (appointments.length === 0) {
            alert('No appointments to export.');
            return;
        }

        const csvContent = [
            ['Company/Hospital', 'Location', 'Date', 'From Time', 'To Time', 'Purpose', 'Contact', 'Notes', 'Status'],
            ...appointments.map(a => [
                a.company || '',
                a.location || '',
                a.date || '',
                a.fromTime || '',
                a.toTime || '',
                a.purpose || '',
                a.contact || '',
                a.notes || '',
                a.status || 'pending'
            ])
        ].map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        
        const now = new Date();
        const timestamp = now.toISOString().slice(0, 19).replace(/[:\-T]/g, '');
        link.setAttribute('href', url);
        link.setAttribute('download', `appointments_${timestamp}.csv`);
        link.style.visibility = 'hidden';
        
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    loadFromServer();
});
