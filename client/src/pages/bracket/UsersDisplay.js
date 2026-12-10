import React from 'react'
import { useState, useEffect } from 'react'
import axios from 'axios'
import Table from 'react-bootstrap/Table';

export default function UsersDisplay() {
    const [users, setUsers] = useState([])

    const customStyles = {
        content: {
            top: '50%',
            left: '50%',
            right: 'auto',
            bottom: 'auto',
            marginRight: '-50%',
            transform: 'translate(-50%, -50%)',
        },
    };
    useEffect(() => {
        async function fetchUsers() {
            try {
                const response = await axios("/api/ncaab_bracket/entries")
                setUsers(response.data.sort((a, b) => a.entry_name.localeCompare(b.entry_name)));
            } catch (e) {
                console.log(e)
            }
        }
        fetchUsers()
    }, [])

    const tableGrid =
        users.map(entry =>
            <tr key={entry.id}>
                <>
                    <td>{entry.entry_name}</td>
                </>
            </tr>
        )


    return (
        <div className='container'>
            <div className="table" style={{paddingBottom: 80}}>
                <h2>Signed Up:</h2>
                <Table striped bordered hover>
                    <thead>
                        <tr>
                            <th>Name</th>
                        </tr>
                    </thead>
                    <tbody>
                        {tableGrid}
                    </tbody>
                </Table>

            </div>
        </div>
    )
}

